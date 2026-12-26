from __future__ import annotations

import json
import threading
from dataclasses import dataclass
from typing import Callable

from .agents import AgentRuntime
from .config import AppConfig
from .handoff import HandoffManager
from .models import AgentConfig, StatusNote, ToolResult
from .pool import PoolExhausted, ProviderPool
from .tools import ToolManager


@dataclass
class RunResult:
    ok: bool
    report: str
    handoff_path: str


class Runner:
    def __init__(
        self,
        config: AppConfig,
        pool: ProviderPool,
        handoff: HandoffManager,
        tools: ToolManager,
        stop_event: threading.Event | None = None,
        on_event: Callable[[str, str], None] | None = None,
        on_note: Callable[[StatusNote], None] | None = None,
        on_token: Callable[[str], None] | None = None,
    ):
        self.config = config
        self.pool = pool
        self.handoff = handoff
        self.tools = tools
        self.stop_event = stop_event or threading.Event()
        self.on_event = on_event or (lambda kind, text: None)
        self.on_note = on_note or (lambda note: None)
        self.on_token = on_token or (lambda text: None)
        self.runtime = AgentRuntime(pool, handoff)

    def run(self, task: str, mode: str = "fast", resume: bool = False, agent_ids: list[str] | None = None) -> RunResult:
        if mode not in {"fast", "pipeline", "handoff"}:
            raise ValueError("Mod fast, pipeline veya handoff olmalı.")
        if not task.strip():
            raise ValueError("Görev boş olamaz.")
        self.handoff.start(task.strip(), mode, resume=resume)
        self.handoff.create_checkpoint("run-start")
        selected = agent_ids or []
        if mode in {"fast", "handoff"}:
            if len(selected) > 1:
                return self._multi_fast(task.strip(), mode, selected)
            return self._single(task.strip(), mode, selected[0] if selected else None)
        return self._pipeline(task.strip(), selected or None)

    def _single(self, task: str, mode: str, agent_id: str | None = None) -> RunResult:
        agents = [agent for agent in self.config.agents if agent.enabled and (agent_id is None or agent.id == agent_id)]
        if not agents:
            self.handoff.block("Etkin ajan yok.")
            return RunResult(False, "Etkin ajan yok; config.json veya Desktop üzerinden ajan ekleyin.", str(self.handoff.markdown_path))
        agent = agents[0]
        system = agent.system_prompt + "\nKullanıcıya doğrudan, teknik ve dürüst yanıt ver. Canlı handoff bağlamındaki tamamlanmış işi tekrarlama."
        if mode == "handoff":
            system += "\nBüyük adımlar checkpoint üzerinden sürdürülür. Test veya dosya değişikliği kanıtı yoksa başarı iddia etme."
        self.on_event("agent", f"{agent.name} · {mode}")
        try:
            completion = self.pool.complete(
                [{"role": "user", "content": task + "\n\nCANLI CHECKPOINT:\n" + self.handoff.context_note()}],
                system=system, preferred_provider=agent.provider_id, model=agent.model,
                temperature=0.4, max_tokens=2048, stream=True, on_token=self.on_token,
                failover=(mode == "handoff"),
            )
            self.handoff.add_usage(completion.usage)
            note = StatusNote(agent.id, agent.name, "done", mesaj=completion.content[-2000:], sonraki_adim="Tamamlandı.", provider_id=completion.provider_id, model=completion.model)
            self.handoff.add_note(note.to_dict())
            self.handoff.complete_step(f"{agent.name} {mode} yanıtını tamamladı.")
            self.handoff.finish()
            self.handoff.create_checkpoint("completed")
            return RunResult(True, completion.content, str(self.handoff.markdown_path))
        except InterruptedError:
            self.handoff.update(status="stopped", next_step="Kullanıcı tarafından durduruldu; checkpoint üzerinden devam edilebilir.")
            raise
        except Exception as error:
            self.handoff.block(str(error))
            return RunResult(False, str(error), str(self.handoff.markdown_path))

    def _multi_fast(self, task: str, mode: str, agent_ids: list[str]) -> RunResult:
        reports = []
        for agent_id in agent_ids:
            result = self._single(task, mode, agent_id)
            if not result.ok:
                return result
            reports.append(result.report)
        self.handoff.finish()
        return RunResult(True, "\n\n".join(reports), str(self.handoff.markdown_path))

    def _should_run(self, agent: AgentConfig, has_errors: bool) -> bool:
        if agent.condition == "on_error":
            return has_errors
        if agent.condition == "on_success":
            return not has_errors
        return True

    def _pipeline(self, task: str, agent_ids: list[str] | None = None) -> RunResult:
        agents = [agent for agent in self.config.agents if agent.enabled and (not agent_ids or agent.id in agent_ids)]
        if not agents:
            self.handoff.block("Pipeline için etkin ajan yok.")
            return RunResult(False, "Pipeline için etkin ajan yok.", str(self.handoff.markdown_path))
        max_rounds = max(1, int(self.config.runner.get("max_rounds", 4)))
        statuses: dict[str, str] = {agent.id: "idle" for agent in agents}
        notes: list[StatusNote] = []
        successful_tests: dict[str, list[ToolResult]] = {agent.id: [] for agent in agents}
        needs_retest = any(agent.role == "tester" for agent in agents)
        final_report = ""

        for round_number in range(1, max_rounds + 1):
            if self.stop_event.is_set():
                raise InterruptedError("Pipeline durduruldu.")
            self.on_event("round", f"Tur {round_number}/{max_rounds}")
            self.handoff.update(status="running", next_step=f"Pipeline turu {round_number}/{max_rounds}")
            round_progress = False
            for agent in agents:
                if self.stop_event.is_set():
                    raise InterruptedError("Pipeline durduruldu.")
                has_errors = bool(self.handoff.state.get("open_errors")) or any(status == "error" for status in statuses.values())
                if not self._should_run(agent, has_errors):
                    self.on_event("agent", f"{agent.name} koşul nedeniyle atlandı ({agent.condition})")
                    continue
                if statuses[agent.id] == "done" and agent.role != "tester":
                    continue
                if agent.role == "tester" and statuses[agent.id] == "done" and not needs_retest:
                    continue
                statuses[agent.id] = "running"
                self.on_event("agent", f"{agent.name} başladı · yetkiler={agent.permissions}")
                self.handoff.update(current_agent=agent.name)
                if agent.role == "tester" and needs_retest:
                    successful_tests[agent.id] = []
                feedback = ""
                raw_previous = ""
                agent.max_retries = max(1, min(20, int(agent.max_retries or self.config.runner.get("max_retries", 3))))
                for attempt in range(1, agent.max_retries + 1):
                    try:
                        note, completion, raw_previous = self.runtime.run_once(agent, task, notes, feedback, attempt)
                        self.handoff.add_usage(completion.usage)
                    except InterruptedError:
                        statuses[agent.id] = "error"
                        self.handoff.update(status="stopped")
                        raise
                    except PoolExhausted as error:
                        statuses[agent.id] = "error"
                        checkpoint = self.handoff.create_checkpoint("pool-exhausted")
                        return RunResult(False, f"API havuzu tükendi; gereksiz retry yapılmadan duruldu.\n{error}\nCheckpoint: {checkpoint}", str(self.handoff.markdown_path))
                    except Exception as error:
                        note = StatusNote(agent.id, agent.name, "error", hata=str(error), sonraki_adim="Aynı veya yedek modelle yeniden dene.", attempt=attempt)
                    note.attempt = attempt
                    notes.append(note)
                    statuses[agent.id] = note.durum
                    self.handoff.add_note(note.to_dict())
                    self.on_note(note)
                    self.on_event("note", f"[{agent.name}] {note.durum} · {note.mesaj or note.hata or note.sonraki_adim}")
                    tool_results = self.tools.handle_note(note, agent)
                    if tool_results:
                        round_progress = True
                        successful_tests[agent.id].extend([result for result in tool_results if result.kind == "test" and result.ok])
                        if any(result.changed_files for result in tool_results):
                            needs_retest = True
                        feedback = "\n\n".join(result.to_status_text()[-6000:] for result in tool_results)[-12000:]
                        self.on_event("tool", feedback[-2500:])
                    failed_tools = [result for result in tool_results if not result.ok]
                    if failed_tools:
                        statuses[agent.id] = "error"
                        for result in failed_tools:
                            self.handoff.add_error(result.summary)
                        feedback += "\nAraç başarısız/reddedildi. Hatayı analiz et veya alternatif üret; yapılmayan işi yapılmış sayma."
                        continue

                    # Tester cannot finish merely by claiming success in natural language.
                    if agent.role == "tester" and note.durum == "done" and not successful_tests[agent.id]:
                        statuses[agent.id] = "error"
                        feedback += "\nTester için en az bir gerçek, exit=0 test/build kanıtı zorunlu. Uygun komutu komut alanında iste."
                        self.handoff.add_error("Tester gerçek test/build kanıtı olmadan done verdi.")
                        continue
                    if note.durum == "done":
                        statuses[agent.id] = "done"
                        final_report = note.mesaj or final_report
                        self.handoff.complete_step(f"{agent.name}: {note.mesaj or note.sonraki_adim}", note.sonraki_adim)
                        self.handoff.clear_error()
                        round_progress = True
                        if agent.role == "tester":
                            needs_retest = False
                        break
                    if note.durum in {"blocked", "error"}:
                        statuses[agent.id] = "error"
                        if not feedback:
                            feedback = f"Önceki geçersiz/başarısız fiş:\n{raw_previous[-5000:]}\nHatayı çöz veya yeni bir küçük araç adımı iste."
                        continue
                    statuses[agent.id] = "running"
                    if not tool_results and not raw_previous:
                        feedback = "Yanıt alınamadı; protokole uygun yeniden dene."
                if statuses[agent.id] != "done":
                    statuses[agent.id] = "error"
                    self.handoff.add_error(f"{agent.name} max_retries={agent.max_retries} içinde çözüme ulaşamadı.")
                    self.on_event("error", f"{agent.name} retry sınırı doldu; diğer ajanlara durum fişiyle devredildi.")

            has_errors = bool(self.handoff.state.get("open_errors")) or any(status == "error" for status in statuses.values())
            unconditional = [agent for agent in agents if agent.condition == "always"]
            unconditional_done = all(statuses[agent.id] == "done" for agent in unconditional)
            if not has_errors and unconditional_done and not needs_retest:
                self.handoff.finish()
                self.handoff.create_checkpoint("completed")
                report = final_report or "Pipeline tüm zorunlu ajanlar ve gerçek test kanıtlarıyla tamamlandı."
                return RunResult(True, report, str(self.handoff.markdown_path))
            if not round_progress and round_number == max_rounds:
                break
            if has_errors:
                # Completed Tester is rerun after a Debugger/Coder file change.
                needs_retest = True

        reason = f"Pipeline max_rounds={max_rounds} ve/veya max_retries sınırında çözülemedi. Ajan durumları: {json.dumps(statuses, ensure_ascii=False)}"
        self.handoff.block(reason)
        checkpoint = self.handoff.create_checkpoint("blocked")
        report = reason + f"\nCheckpoint: {checkpoint}\nAçık hatalar: {json.dumps(self.handoff.state.get('open_errors', [])[-8:], ensure_ascii=False)}"
        return RunResult(False, report, str(self.handoff.markdown_path))
