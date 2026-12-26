from __future__ import annotations

import json
import queue
import threading
import time
import tkinter as tk
from pathlib import Path
from tkinter import messagebox, ttk

from core.config import AppConfig, initialize_project, new_id
from core.handoff import HandoffManager
from core.models import AgentConfig, StatusNote
from core.pool import ProviderPool
from core.runner import RunResult, Runner
from core.tools import ToolManager


class AgentDialog(tk.Toplevel):
    def __init__(self, app: "DesktopApp", agent: AgentConfig | None = None):
        super().__init__(app.root)
        self.app = app
        self.agent = agent
        self.title("Ajan düzenle" if agent else "Sınırsız ajan havuzuna ekle")
        self.geometry("650x680")
        self.transient(app.root)
        self.grab_set()
        body = ttk.Frame(self, padding=16)
        body.pack(fill="both", expand=True)
        self.vars = {
            "name": tk.StringVar(value=agent.name if agent else ""),
            "role": tk.StringVar(value=agent.role if agent else "custom"),
            "provider_id": tk.StringVar(value=agent.provider_id if agent else app.config.providers[0].id),
            "model": tk.StringVar(value=agent.model if agent else ""),
            "condition": tk.StringVar(value=agent.condition if agent else "always"),
            "max_retries": tk.IntVar(value=agent.max_retries if agent else 3),
            "enabled": tk.BooleanVar(value=agent.enabled if agent else True),
        }
        self.permission_vars = {permission: tk.BooleanVar(value=permission in (agent.permissions if agent else [])) for permission in ("file", "terminal", "search", "test")}
        row = 0
        for key, label in (("name", "Ajan adı"), ("role", "Rol"), ("provider_id", "Sağlayıcı"), ("model", "Model (boş=credential model)"), ("condition", "Koşul"), ("max_retries", "max_retries")):
            ttk.Label(body, text=label).grid(row=row, column=0, sticky="w", pady=6)
            if key == "role":
                widget = ttk.Combobox(body, textvariable=self.vars[key], values=["custom", "coder", "tester", "debugger", "helper"], state="readonly")
            elif key == "provider_id":
                widget = ttk.Combobox(body, textvariable=self.vars[key], values=[provider.id for provider in app.config.providers], state="readonly")
            elif key == "condition":
                widget = ttk.Combobox(body, textvariable=self.vars[key], values=["always", "on_error", "on_success"], state="readonly")
            elif key == "max_retries":
                widget = ttk.Spinbox(body, from_=1, to=20, textvariable=self.vars[key])
            else:
                widget = ttk.Entry(body, textvariable=self.vars[key])
            widget.grid(row=row, column=1, sticky="ew", pady=6)
            row += 1
        ttk.Label(body, text="Araç yetkileri").grid(row=row, column=0, sticky="w", pady=6)
        permissions = ttk.Frame(body)
        permissions.grid(row=row, column=1, sticky="w")
        for permission, var in self.permission_vars.items():
            ttk.Checkbutton(permissions, text=permission, variable=var).pack(side="left", padx=4)
        row += 1
        ttk.Checkbutton(body, text="Etkin", variable=self.vars["enabled"]).grid(row=row, column=1, sticky="w", pady=6)
        row += 1
        ttk.Label(body, text="Rol / system prompt").grid(row=row, column=0, sticky="nw", pady=6)
        self.prompt = tk.Text(body, height=18, wrap="word")
        self.prompt.grid(row=row, column=1, sticky="nsew", pady=6)
        self.prompt.insert("1.0", agent.system_prompt if agent else "Kısa durum fişleriyle çalış. Yalnızca gerçek araç kanıtına dayan.")
        body.columnconfigure(1, weight=1)
        body.rowconfigure(row, weight=1)
        buttons = ttk.Frame(body)
        buttons.grid(row=row + 1, column=1, sticky="e", pady=12)
        ttk.Button(buttons, text="Vazgeç", command=self.destroy).pack(side="left", padx=4)
        ttk.Button(buttons, text="Kaydet", command=self.save).pack(side="left")

    def save(self) -> None:
        if not self.vars["name"].get().strip():
            messagebox.showerror("Eksik alan", "Ajan adı gerekli.", parent=self)
            return
        agent = AgentConfig(
            id=self.agent.id if self.agent else new_id("agent"),
            name=self.vars["name"].get().strip(), role=self.vars["role"].get(),
            provider_id=self.vars["provider_id"].get(), model=self.vars["model"].get().strip(),
            system_prompt=self.prompt.get("1.0", "end").strip(),
            permissions=[key for key, var in self.permission_vars.items() if var.get()],
            enabled=self.vars["enabled"].get(), condition=self.vars["condition"].get(),
            max_retries=self.vars["max_retries"].get(),
        )
        if self.agent:
            index = self.app.config.agents.index(self.agent)
            self.app.config.agents[index] = agent
            self.app.config.save()
        else:
            self.app.config.add_agent(agent)
        self.app.refresh_agents()
        self.destroy()


class DesktopApp:
    def __init__(self, root: tk.Tk, config_path: Path, keys_path: Path):
        self.root = root
        self.config_path, self.keys_path = config_path, keys_path
        self.config = AppConfig(config_path, keys_path)
        self.handoff = HandoffManager(self.config.workspace)
        self.stop_event = threading.Event()
        self.events: queue.Queue = queue.Queue()
        self.approvals: dict[str, tuple[threading.Event, dict[str, bool]]] = {}
        self.runner_thread: threading.Thread | None = None
        self.last_pool_refresh = 0.0
        self.last_handoff_refresh = 0.0
        self.pool = ProviderPool(self.config, self.handoff, self.stop_event, self.event)
        self.root.title("KABUK — Dinamik Çoklu Ajan Desktop")
        self.root.geometry("1240x820")
        self.root.minsize(900, 640)
        self._style()
        self.active_model = tk.StringVar(value="Aktif model: —")
        self.run_status = tk.StringVar(value="Hazır")
        self.mode = tk.StringVar(value="pipeline")
        self.resume_id = tk.StringVar(value="")
        self._build()
        self.refresh_agents()
        self.refresh_pool()
        self.refresh_handoff()
        self.refresh_checkpoints()
        self.root.after(150, self.poll)
        self.root.protocol("WM_DELETE_WINDOW", self.close)

    def _style(self) -> None:
        style = ttk.Style(self.root)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass
        style.configure("Title.TLabel", font=("TkDefaultFont", 15, "bold"))
        style.configure("Status.TLabel", foreground="#38761d")

    def _build(self) -> None:
        header = ttk.Frame(self.root, padding=(12, 9))
        header.pack(fill="x")
        ttk.Label(header, text="KABUK", style="Title.TLabel").pack(side="left")
        ttk.Label(header, textvariable=self.active_model).pack(side="left", padx=18)
        ttk.Label(header, textvariable=self.run_status, style="Status.TLabel").pack(side="right")
        self.notebook = ttk.Notebook(self.root)
        self.notebook.pack(fill="both", expand=True, padx=10, pady=(0, 10))
        self.run_tab = ttk.Frame(self.notebook, padding=10)
        self.agents_tab = ttk.Frame(self.notebook, padding=10)
        self.providers_tab = ttk.Frame(self.notebook, padding=10)
        self.handoff_tab = ttk.Frame(self.notebook, padding=10)
        self.notebook.add(self.run_tab, text="Çalıştır")
        self.notebook.add(self.agents_tab, text="Dinamik Ajanlar")
        self.notebook.add(self.providers_tab, text="Sağlayıcı / API Havuzu")
        self.notebook.add(self.handoff_tab, text="HANDOFF & Checkpoint")
        self._build_run()
        self._build_agents()
        self._build_providers()
        self._build_handoff()

    def _build_run(self) -> None:
        top = ttk.Frame(self.run_tab)
        top.pack(fill="x")
        ttk.Label(top, text="Görev").pack(anchor="w")
        self.task = tk.Text(top, height=6, wrap="word")
        self.task.pack(fill="x", pady=5)
        self.task.insert("1.0", "Bu projeyi incele, gerekli düzeltmeyi uygula ve gerçek testlerle doğrula.")
        controls = ttk.Frame(top)
        controls.pack(fill="x", pady=4)
        ttk.Label(controls, text="--mode").pack(side="left")
        ttk.Combobox(controls, textvariable=self.mode, values=["fast", "pipeline", "handoff"], state="readonly", width=12).pack(side="left", padx=6)
        ttk.Button(controls, text="Başlat", command=self.start_run).pack(side="left", padx=4)
        ttk.Button(controls, text="Ctrl+C / Güvenli durdur", command=self.stop_run).pack(side="left", padx=4)
        ttk.Button(controls, text="Manuel checkpoint", command=self.create_checkpoint).pack(side="left", padx=4)
        ttk.Label(controls, text="Resume:").pack(side="left", padx=(18, 3))
        ttk.Entry(controls, textvariable=self.resume_id, width=28).pack(side="left")
        panes = ttk.Panedwindow(self.run_tab, orient="horizontal")
        panes.pack(fill="both", expand=True, pady=8)
        left = ttk.Frame(panes)
        right = ttk.Frame(panes)
        panes.add(left, weight=1)
        panes.add(right, weight=2)
        ttk.Label(left, text="Anlık ajan durum kartları").pack(anchor="w")
        columns = ("status", "model", "next")
        self.agent_status = ttk.Treeview(left, columns=columns, show="tree headings")
        self.agent_status.heading("#0", text="Ajan")
        self.agent_status.heading("status", text="Durum")
        self.agent_status.heading("model", text="Model")
        self.agent_status.heading("next", text="Sonraki adım")
        self.agent_status.column("#0", width=120)
        self.agent_status.column("status", width=75)
        self.agent_status.column("model", width=150)
        self.agent_status.column("next", width=230)
        self.agent_status.pack(fill="both", expand=True)
        ttk.Label(right, text="[agent] / [tool] canlı log ve streaming").pack(anchor="w")
        self.log = tk.Text(right, wrap="word", state="disabled", background="#0c0f0c", foreground="#d9e7d2", insertbackground="#b9f56a")
        self.log.pack(fill="both", expand=True)

    def _build_agents(self) -> None:
        buttons = ttk.Frame(self.agents_tab)
        buttons.pack(fill="x")
        ttk.Button(buttons, text="Yeni ajan", command=lambda: AgentDialog(self)).pack(side="left", padx=3)
        ttk.Button(buttons, text="Düzenle", command=self.edit_agent).pack(side="left", padx=3)
        ttk.Button(buttons, text="Sil", command=self.delete_agent).pack(side="left", padx=3)
        ttk.Label(buttons, text="Sayı sınırı yok · değişiklikler config.json + keys.json olarak atomik kaydedilir").pack(side="right")
        columns = ("role", "provider", "model", "permissions", "condition", "retries", "enabled")
        self.agents_tree = ttk.Treeview(self.agents_tab, columns=columns, show="tree headings")
        self.agents_tree.heading("#0", text="Ajan / id")
        for column in columns:
            self.agents_tree.heading(column, text=column)
        self.agents_tree.column("#0", width=180)
        self.agents_tree.column("permissions", width=180)
        self.agents_tree.column("model", width=220)
        self.agents_tree.pack(fill="both", expand=True, pady=8)
        self.agents_tree.bind("<Double-1>", lambda event: self.edit_agent())

    def _build_providers(self) -> None:
        buttons = ttk.Frame(self.providers_tab)
        buttons.pack(fill="x")
        ttk.Button(buttons, text="Özel OpenAI endpoint", command=self.add_provider).pack(side="left", padx=3)
        ttk.Button(buttons, text="API key + model ekle", command=self.add_key).pack(side="left", padx=3)
        ttk.Button(buttons, text="Cooldown sıfırla", command=self.reset_pool).pack(side="left", padx=3)
        ttk.Button(buttons, text="Seçili sağlayıcıyı test et", command=self.test_provider).pack(side="left", padx=3)
        columns = ("credential", "model", "wait", "requests", "error")
        self.pool_tree = ttk.Treeview(self.providers_tab, columns=columns, show="tree headings")
        self.pool_tree.heading("#0", text="Sağlayıcı")
        for column in columns:
            self.pool_tree.heading(column, text=column)
        self.pool_tree.column("#0", width=150)
        self.pool_tree.column("credential", width=170)
        self.pool_tree.column("model", width=240)
        self.pool_tree.column("wait", width=70)
        self.pool_tree.column("requests", width=70)
        self.pool_tree.column("error", width=380)
        self.pool_tree.pack(fill="both", expand=True, pady=8)
        ttk.Label(self.providers_tab, text="Havuz kota kesintisini azaltır; sınırsız kullanım sağlamaz. keys.json .gitignore içindedir.").pack(anchor="w")

    def _build_handoff(self) -> None:
        panes = ttk.Panedwindow(self.handoff_tab, orient="horizontal")
        panes.pack(fill="both", expand=True)
        left, right = ttk.Frame(panes), ttk.Frame(panes)
        panes.add(left, weight=2)
        panes.add(right, weight=1)
        ttk.Label(left, text="Canlı HANDOFF.md önizleme").pack(anchor="w")
        self.handoff_text = tk.Text(left, wrap="word")
        self.handoff_text.pack(fill="both", expand=True)
        buttons = ttk.Frame(right)
        buttons.pack(fill="x")
        ttk.Button(buttons, text="Checkpoint oluştur", command=self.create_checkpoint).pack(side="left", padx=3)
        ttk.Button(buttons, text="Devam için yükle", command=self.load_checkpoint).pack(side="left", padx=3)
        ttk.Button(buttons, text="Git patch geri al", command=self.rollback_checkpoint).pack(side="left", padx=3)
        self.checkpoint_tree = ttk.Treeview(right, columns=("label", "git"), show="tree headings")
        self.checkpoint_tree.heading("#0", text="Checkpoint ID")
        self.checkpoint_tree.heading("label", text="Etiket")
        self.checkpoint_tree.heading("git", text="Git diff")
        self.checkpoint_tree.pack(fill="both", expand=True, pady=8)

    def event(self, kind: str, text: str) -> None:
        self.events.put(("log", kind, text))
        if kind == "model":
            self.events.put(("model", text))

    def refresh_agents(self) -> None:
        self.agents_tree.delete(*self.agents_tree.get_children())
        self.agent_status.delete(*self.agent_status.get_children())
        for agent in self.config.agents:
            self.agents_tree.insert("", "end", iid=agent.id, text=f"{agent.name} · {agent.id}", values=(agent.role, agent.provider_id, agent.model or "credential model", ", ".join(agent.permissions), agent.condition, agent.max_retries, agent.enabled))
            self.agent_status.insert("", "end", iid=agent.id, text=agent.name, values=("idle", agent.model or "credential model", ""))

    def selected_agent(self) -> AgentConfig | None:
        selected = self.agents_tree.selection()
        return next((agent for agent in self.config.agents if agent.id == selected[0]), None) if selected else None

    def edit_agent(self) -> None:
        agent = self.selected_agent()
        if agent:
            AgentDialog(self, agent)

    def delete_agent(self) -> None:
        agent = self.selected_agent()
        if agent and messagebox.askyesno("Ajanı sil", f"{agent.name} kaldırılsın mı?"):
            self.config.remove_agent(agent.id)
            self.refresh_agents()

    def add_provider(self) -> None:
        dialog = tk.Toplevel(self.root)
        dialog.title("Özel OpenAI-uyumlu sağlayıcı")
        dialog.geometry("520x290")
        dialog.grab_set()
        vars = {"id": tk.StringVar(value=new_id("custom")), "name": tk.StringVar(), "url": tk.StringVar(value="https://"), "kind": tk.StringVar(value="openai")}
        body = ttk.Frame(dialog, padding=16)
        body.pack(fill="both", expand=True)
        for row, (key, label) in enumerate((("id", "ID"), ("name", "Ad"), ("url", "base_url"), ("kind", "API formatı"))):
            ttk.Label(body, text=label).grid(row=row, column=0, sticky="w", pady=7)
            if key == "kind":
                widget = ttk.Combobox(body, textvariable=vars[key], values=["openai", "anthropic"], state="readonly")
            else:
                widget = ttk.Entry(body, textvariable=vars[key], width=48)
            widget.grid(row=row, column=1, sticky="ew", pady=7)
        body.columnconfigure(1, weight=1)
        def save() -> None:
            try:
                self.config.add_custom_provider(vars["id"].get(), vars["name"].get() or vars["id"].get(), vars["url"].get(), vars["kind"].get())
                self.refresh_pool()
                dialog.destroy()
            except ValueError as error:
                messagebox.showerror("Sağlayıcı", str(error), parent=dialog)
        ttk.Button(body, text="Kaydet", command=save).grid(row=4, column=1, sticky="e")

    def add_key(self) -> None:
        dialog = tk.Toplevel(self.root)
        dialog.title("Sınırsız API havuzuna credential ekle")
        dialog.geometry("540x290")
        dialog.grab_set()
        provider_var, model_var = tk.StringVar(value=self.config.providers[0].id), tk.StringVar()
        key_var = tk.StringVar()
        body = ttk.Frame(dialog, padding=16)
        body.pack(fill="both", expand=True)
        for row, (label, var) in enumerate((("Sağlayıcı", provider_var), ("API key (offline boş olabilir)", key_var), ("Model", model_var))):
            ttk.Label(body, text=label).grid(row=row, column=0, sticky="w", pady=8)
            if row == 0:
                widget = ttk.Combobox(body, textvariable=var, values=[provider.id for provider in self.config.providers], state="readonly")
            else:
                widget = ttk.Entry(body, textvariable=var, show="*" if row == 1 else "", width=44)
            widget.grid(row=row, column=1, sticky="ew", pady=8)
        body.columnconfigure(1, weight=1)
        def save() -> None:
            if not model_var.get().strip():
                messagebox.showerror("Model", "Model gerekli.", parent=dialog)
                return
            self.config.add_credential(provider_var.get(), key_var.get(), model_var.get().strip())
            self.pool = ProviderPool(self.config, self.handoff, self.stop_event, self.event)
            self.refresh_pool()
            dialog.destroy()
        ttk.Button(body, text="Havuza ekle", command=save).grid(row=3, column=1, sticky="e")

    def refresh_pool(self) -> None:
        self.pool_tree.delete(*self.pool_tree.get_children())
        for row in self.pool.cooldown_table():
            self.pool_tree.insert("", "end", iid=row["credential_id"], text=row["provider"], values=(row["credential_id"], row["model"], f"{row['waiting']}s", row["requests"], row["last_error"][:220]))

    def reset_pool(self) -> None:
        self.pool.reset_cooldowns()
        self.refresh_pool()

    def test_provider(self) -> None:
        selected = self.pool_tree.selection()
        provider_id = next((row["provider_id"] for row in self.pool.cooldown_table() if row["credential_id"] == selected[0]), "") if selected else ""
        if not provider_id:
            messagebox.showinfo("Sağlayıcı", "Önce havuzdan bir credential seçin.")
            return
        def work() -> None:
            try:
                models = self.pool.test_models(provider_id)
                self.events.put(("log", "pool", f"Model testi başarılı: {len(models)} model\n" + "\n".join(models[:40])))
            except Exception as error:
                self.events.put(("log", "error", str(error)))
        threading.Thread(target=work, daemon=True).start()

    def refresh_handoff(self) -> None:
        content = self.handoff.to_markdown()
        self.handoff_text.delete("1.0", "end")
        self.handoff_text.insert("1.0", content)

    def refresh_checkpoints(self) -> None:
        self.checkpoint_tree.delete(*self.checkpoint_tree.get_children())
        for item in self.handoff.list_checkpoints():
            self.checkpoint_tree.insert("", "end", iid=item["id"], text=item["id"], values=(item.get("label"), item.get("git")))

    def create_checkpoint(self) -> None:
        checkpoint_id = self.handoff.create_checkpoint("desktop-manual")
        self.refresh_checkpoints()
        self.refresh_handoff()
        self.run_status.set(f"Checkpoint: {checkpoint_id}")

    def selected_checkpoint(self) -> str:
        selected = self.checkpoint_tree.selection()
        return selected[0] if selected else self.resume_id.get().strip()

    def load_checkpoint(self) -> None:
        checkpoint_id = self.selected_checkpoint()
        if not checkpoint_id:
            return
        state = self.handoff.load_checkpoint(checkpoint_id)
        self.resume_id.set(checkpoint_id)
        self.mode.set(state.get("mode", "pipeline"))
        self.task.delete("1.0", "end")
        self.task.insert("1.0", state.get("task", ""))
        self.notebook.select(self.run_tab)
        self.refresh_handoff()

    def rollback_checkpoint(self) -> None:
        checkpoint_id = self.selected_checkpoint()
        if checkpoint_id and messagebox.askyesno("Geri alma", "Checkpoint git patch'i geri alınsın mı? Önce --check yapılır; temiz uygulanmazsa dosyalar değişmez."):
            ok, message = self.handoff.rollback(checkpoint_id)
            messagebox.showinfo("Checkpoint", message)
            self.refresh_handoff()

    def start_run(self) -> None:
        if self.runner_thread and self.runner_thread.is_alive():
            return
        task = self.task.get("1.0", "end").strip()
        if not task:
            messagebox.showerror("Görev", "Görev boş olamaz.")
            return
        self.stop_event.clear()
        resume_id = self.resume_id.get().strip()
        if resume_id:
            state = self.handoff.load_checkpoint(resume_id)
            original = str(state.get("task", ""))
            if task != original:
                task = original + "\n\nDevam talimatı:\n" + task
        self.pool = ProviderPool(self.config, self.handoff, self.stop_event, self.event)
        tools = ToolManager(self.config, self.handoff, self.stop_event, self.request_approval, self.event)
        runner = Runner(self.config, self.pool, self.handoff, tools, self.stop_event, self.event, self.note, lambda text: self.events.put(("token", text)))
        self.run_status.set("Çalışıyor")
        def work() -> None:
            try:
                result = runner.run(task, self.mode.get(), resume=bool(resume_id))
                self.events.put(("done", result))
            except (InterruptedError, KeyboardInterrupt):
                tools.cancel()
                self.events.put(("log", "agent", "Güvenli iptal tamamlandı."))
                self.events.put(("done", RunResult(False, "Kullanıcı tarafından durduruldu.", str(self.handoff.markdown_path))))
            except Exception as error:
                self.handoff.block(str(error))
                self.events.put(("done", RunResult(False, str(error), str(self.handoff.markdown_path))))
        self.runner_thread = threading.Thread(target=work, daemon=True)
        self.runner_thread.start()

    def stop_run(self) -> None:
        self.stop_event.set()
        for event, response in self.approvals.values():
            response["approved"] = False
            event.set()
        self.run_status.set("Durduruluyor")

    def note(self, note: StatusNote) -> None:
        self.events.put(("note", note))

    def request_approval(self, kind: str, data: dict) -> bool:
        request_id = new_id("approval")
        event, response = threading.Event(), {"approved": False}
        self.approvals[request_id] = (event, response)
        self.events.put(("approval", request_id, kind, data))
        event.wait()
        self.approvals.pop(request_id, None)
        return response["approved"]

    def show_approval(self, request_id: str, kind: str, data: dict) -> None:
        detail = json.dumps({key: value for key, value in data.items() if key != "content_preview"}, ensure_ascii=False, indent=2)
        if data.get("content_preview"):
            detail += "\n\nİçerik önizleme:\n" + data["content_preview"][:2400]
        title = "Tehlikeli işlem / workspace dışı" if data.get("dangerous") or data.get("outside_workspace") else "Komut / dosya onayı"
        approved = messagebox.askyesno(title, detail[:7000], parent=self.root)
        if request_id in self.approvals:
            event, response = self.approvals[request_id]
            response["approved"] = approved
            event.set()

    def append_log(self, text: str) -> None:
        self.log.configure(state="normal")
        self.log.insert("end", text)
        self.log.see("end")
        self.log.configure(state="disabled")

    def poll(self) -> None:
        try:
            while True:
                item = self.events.get_nowait()
                kind = item[0]
                if kind == "log":
                    self.append_log(f"[{item[1]}] {item[2]}\n")
                elif kind == "token":
                    self.append_log(item[1])
                elif kind == "model":
                    self.active_model.set("Aktif model: " + item[1])
                elif kind == "note":
                    note: StatusNote = item[1]
                    if self.agent_status.exists(note.agent_id):
                        self.agent_status.item(note.agent_id, values=(note.durum, note.model, note.sonraki_adim or note.hata))
                    self.refresh_handoff()
                elif kind == "approval":
                    self.show_approval(item[1], item[2], item[3])
                elif kind == "done":
                    result: RunResult = item[1]
                    self.run_status.set("Tamamlandı" if result.ok else "Durduruldu / HANDOFF gerekli")
                    self.append_log(f"\n{result.report}\nHANDOFF: {result.handoff_path}\n")
                    self.refresh_handoff()
                    self.refresh_pool()
                    self.refresh_checkpoints()
        except queue.Empty:
            pass
        now = time.monotonic()
        if now - self.last_pool_refresh > 1.0:
            self.refresh_pool()
            self.last_pool_refresh = now
        if now - self.last_handoff_refresh > 1.0:
            self.refresh_handoff()
            self.last_handoff_refresh = now
        self.root.after(200, self.poll)

    def close(self) -> None:
        self.stop_run()
        self.root.destroy()


def launch(config_path: Path, keys_path: Path) -> None:
    if not config_path.exists():
        initialize_project(config_path, keys_path)
    root = tk.Tk()
    DesktopApp(root, config_path, keys_path)
    root.mainloop()


if __name__ == "__main__":
    launch(Path("config.json").resolve(), Path("keys.json").resolve())
