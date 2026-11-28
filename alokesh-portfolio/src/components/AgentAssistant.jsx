import { useEffect, useRef, useState } from "react";
import { ArrowDown, Check, ChevronDown, Code2, LoaderCircle, Send, ShieldCheck, X } from "lucide-react";

const welcomeMessage = {
  role: "assistant",
  content: "Hi, I’m NOVA. Describe a design or functionality change and I’ll prepare a reviewable proposal. Nothing changes until you approve it."
};

function createDiffPreview(original, updated) {
  const before = original.split("\n");
  const after = updated.split("\n");
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < before.length - prefix &&
    suffix < after.length - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) suffix += 1;

  const contextStart = Math.max(0, prefix - 3);
  const beforeEnd = before.length - suffix;
  const afterEnd = after.length - suffix;
  const beforeChanged = before.slice(contextStart, beforeEnd);
  const afterChanged = after.slice(contextStart, afterEnd);
  const maxPreviewLines = 70;
  const clipped = beforeChanged.length + afterChanged.length > maxPreviewLines;
  const half = Math.floor(maxPreviewLines / 2);
  const beforePreview = clipped
    ? [...beforeChanged.slice(0, half), "... additional original lines omitted ...", ...beforeChanged.slice(-half)]
    : beforeChanged;
  const afterPreview = clipped
    ? [...afterChanged.slice(0, half), "... additional proposed lines omitted ...", ...afterChanged.slice(-half)]
    : afterChanged;

  return [
    ...before.slice(contextStart, prefix).map((text) => ({ kind: "context", text })),
    ...beforePreview.map((text) => ({ kind: text.startsWith("... additional") ? "omitted" : "removed", text })),
    ...afterPreview.map((text) => ({ kind: text.startsWith("... additional") ? "omitted" : "added", text })),
    ...before.slice(beforeEnd, Math.min(before.length, beforeEnd + 3)).map((text) => ({ kind: "context", text }))
  ];
}

function AssistantMark() {
  return (
    <svg aria-hidden="true" className="nova-mark" viewBox="0 0 42 42">
      <path d="M21 3.5 25.7 16.3 38.5 21 25.7 25.7 21 38.5 16.3 25.7 3.5 21 16.3 16.3 21 3.5Z" />
      <circle cx="21" cy="21" r="4.3" />
      <path d="M31.5 6.5v6m-3-3h6M10.5 29.5v6m-3-3h6" />
    </svg>
  );
}

function getStatusLabel(status) {
  if (status.loading) return "CONNECTING";
  if (!status.enabled) return "LOCAL DEV SERVER REQUIRED";
  if (!status.configured) return "SETUP NEEDED";
  return status.model ? `READY · ${status.model}` : "READY";
}

function getDiffLineMarker(kind) {
  if (kind === "added") return "+";
  if (kind === "removed") return "−";
  if (kind === "context") return " ";
  return "…";
}

function ProviderSetup({ status }) {
  if (status.configured && status.enabled) {
    return (
      <div className="nova-provider-note">
        Prompts and relevant source files go to <strong>{status.endpointHost}</strong>. Review every proposed edit before applying.
      </div>
    );
  }

  const heading = status.enabled ? "Connect your AI" : "Run the local dev server";
  const description = status.error || "NOVA's source editing runs only in local development.";
  return (
    <div className="nova-setup-notice">
      <strong>{heading}</strong>
      <p>{description}</p>
      <p>Set <code>NOVA_API_KEY</code> and <code>NOVA_MODEL</code> in the server environment, then restart <code>npm run dev</code>.</p>
      <small>OpenAI-compatible APIs and local model servers are supported. Keys stay on the server.</small>
    </div>
  );
}

function ProposalDiff({ change }) {
  const lines = createDiffPreview(change.original, change.updated);
  return (
    <details className="nova-diff-file">
      <summary><span>{change.path}</span><ArrowDown size={13} /></summary>
      <pre>{lines.map((line, index) => (
        <span className={`nova-diff-line nova-diff-line--${line.kind}`} key={`${index}-${line.kind}`}>
          <i>{getDiffLineMarker(line.kind)}</i>
          {line.text || " "}
        </span>
      ))}</pre>
    </details>
  );
}

function ProposalReview({ proposal, busy, onApprove, onDiscard }) {
  if (!proposal) return null;

  const fileCount = proposal.changes.length;
  return (
    <section aria-label="Proposed code changes" className="nova-proposal">
      <div className="nova-proposal-heading">
        <Code2 size={15} />
        <strong>CHANGE PROPOSAL</strong>
        <span>{fileCount} FILE{fileCount === 1 ? "" : "S"}</span>
      </div>
      <p>Review the diff. NOVA cannot apply it until you choose approve.</p>
      <div className="nova-diff-list">
        {proposal.changes.map((change) => <ProposalDiff change={change} key={change.path} />)}
      </div>
      <div className="nova-proposal-actions">
        <button className="nova-approve" disabled={busy} onClick={onApprove} type="button"><Check size={15} /> APPROVE & APPLY</button>
        <button className="nova-discard" disabled={busy} onClick={onDiscard} type="button">DISCARD</button>
      </div>
    </section>
  );
}

function ConversationMessages({ messages, busy, pendingProposal, notice, onApprove, onDiscard, messageListRef }) {
  return (
    <div aria-live="polite" className="nova-message-list" ref={messageListRef}>
      {messages.map((message, index) => (
        <article className={`nova-message nova-message--${message.role}`} key={`${message.role}-${index}`}>
          {message.role === "assistant" && <span className="nova-message-mark"><AssistantMark /></span>}
          <p>{message.content}</p>
        </article>
      ))}
      {busy && (
        <div className="nova-thinking">
          <LoaderCircle size={15} />
          <span>{pendingProposal ? "SAVING YOUR DECISION…" : "THINKING THROUGH THE CHANGE…"}</span>
        </div>
      )}
      <ProposalReview proposal={pendingProposal} busy={busy} onApprove={onApprove} onDiscard={onDiscard} />
      {notice && <p className="nova-notice" role="alert">{notice}</p>}
    </div>
  );
}

function AssistantPanel({
  status,
  messages,
  draft,
  pendingProposal,
  busy,
  notice,
  usage,
  canPrompt,
  messageListRef,
  promptRef,
  onMinimize,
  onDraftChange,
  onPromptKeyDown,
  onSend,
  onApprove,
  onDiscard
}) {
  return (
    <aside aria-label="NOVA portfolio assistant" className="nova-panel">
      <header className="nova-panel-header">
        <div className="nova-panel-brand">
          <span className="nova-panel-mark"><AssistantMark /></span>
          <span><strong>NOVA</strong><small>PORTFOLIO AGENT</small></span>
        </div>
        <button aria-label="Minimize NOVA" className="nova-minimize" onClick={onMinimize} type="button"><ChevronDown size={18} /></button>
      </header>
      <div className={`nova-status${status.configured && status.enabled ? " nova-status--ready" : ""}`}>
        <span className="nova-status-light" />
        <span>{getStatusLabel(status)}</span>
        {status.configured && status.enabled && <span className="nova-local-tag"><ShieldCheck size={12} /> LOCAL</span>}
      </div>
      <ProviderSetup status={status} />
      {usage && status.configured && status.enabled && (
        <p className="nova-token-usage">TOKENS · prompt {usage.promptTokens} · completion {usage.completionTokens} · total {usage.totalTokens}</p>
      )}
      <ConversationMessages
        busy={busy}
        messageListRef={messageListRef}
        messages={messages}
        notice={notice}
        onApprove={onApprove}
        onDiscard={onDiscard}
        pendingProposal={pendingProposal}
      />
      <form className="nova-prompt-form" onSubmit={onSend}>
        <label className="sr-only" htmlFor="nova-prompt">Tell NOVA what to change</label>
        <textarea
          disabled={!canPrompt}
          id="nova-prompt"
          maxLength={4000}
          onChange={onDraftChange}
          onKeyDown={onPromptKeyDown}
          placeholder={pendingProposal ? "Approve or discard the current proposal first…" : "Describe a design or feature change…"}
          ref={promptRef}
          rows={2}
          value={draft}
        />
        <button aria-label="Send request to NOVA" disabled={!canPrompt || !draft.trim()} type="submit"><Send size={16} /></button>
        <small>CTRL + ENTER TO SEND · HUMAN APPROVAL REQUIRED</small>
      </form>
    </aside>
  );
}

export default function AgentAssistant() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState({ loading: true, enabled: false, configured: false, model: "", endpointHost: "", error: "" });
  const [messages, setMessages] = useState([welcomeMessage]);
  const [draft, setDraft] = useState("");
  const [pendingProposal, setPendingProposal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [usage, setUsage] = useState(null);
  const messageListRef = useRef(null);
  const promptRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/agent/status", { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not read NOVA configuration.");
        setStatus({ loading: false, ...result });
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setStatus({ loading: false, enabled: false, configured: false, model: "", endpointHost: "", error: "NOVA needs the local development server." });
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (open) messageListRef.current?.scrollTo({ top: messageListRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open, pendingProposal, notice]);

  useEffect(() => {
    if (open) promptRef.current?.focus();
  }, [open]);

  async function sendPrompt(event) {
    event.preventDefault();
    const prompt = draft.trim();
    if (!prompt || busy || pendingProposal || !status.enabled || !status.configured) return;

    const userMessage = { role: "user", content: prompt };
    const conversation = [...messages, userMessage];
    setMessages(conversation);
    setDraft("");
    setBusy(true);
    setNotice("");

    try {
      const response = await fetch("/api/agent/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          history: conversation.slice(1, -1).slice(-8).map(({ role, content }) => ({ role, content }))
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "NOVA could not prepare a proposal.");
      setMessages((current) => [...current, { role: "assistant", content: result.reply }]);
      setUsage(result.usage || null);
      if (result.proposalId && result.changes?.length) {
        setPendingProposal({ id: result.proposalId, changes: result.changes });
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "NOVA could not prepare a proposal.");
    } finally {
      setBusy(false);
    }
  }

  async function discardProposal() {
    if (!pendingProposal) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/agent/discard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalId: pendingProposal.id })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not discard the proposal.");
      setPendingProposal(null);
      setNotice("Proposal discarded. No files were changed.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not discard the proposal.");
    } finally {
      setBusy(false);
    }
  }

  async function approveProposal() {
    if (!pendingProposal) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/agent/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalId: pendingProposal.id })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not apply the approved proposal.");
      setPendingProposal(null);
      setMessages((current) => [...current, { role: "assistant", content: `${result.message}\n\nUpdated: ${result.applied.join(", ")}` }]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not apply the approved proposal.");
    } finally {
      setBusy(false);
    }
  }

  const canPrompt = status.enabled && status.configured && !busy && !pendingProposal;

  return (
    <>
      <button
        aria-expanded={open}
        aria-label={open ? "Close NOVA assistant" : "Open NOVA assistant"}
        className={`nova-launcher${open ? " nova-launcher--open" : ""}`}
        onClick={() => setOpen((isOpen) => !isOpen)}
        title="Ask NOVA to propose a portfolio change"
        type="button"
      >
        {open ? <X size={20} /> : <AssistantMark />}
        <span className="nova-launcher-tooltip">{open ? "CLOSE NOVA" : "ASK NOVA"}</span>
        <span className="nova-launcher-pulse" />
      </button>
      {open && (
        <AssistantPanel
          busy={busy}
          canPrompt={canPrompt}
          draft={draft}
          messageListRef={messageListRef}
          messages={messages}
          notice={notice}
          onApprove={approveProposal}
          onDiscard={discardProposal}
          onDraftChange={(event) => setDraft(event.target.value)}
          onMinimize={() => setOpen(false)}
          onPromptKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              event.currentTarget.form.requestSubmit();
            }
          }}
          onSend={sendPrompt}
          pendingProposal={pendingProposal}
          promptRef={promptRef}
          status={status}
          usage={usage}
        />
      )}
    </>
  );
}
