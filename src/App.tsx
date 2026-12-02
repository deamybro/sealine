import { useMemo, useState } from "react";

import { anchorHash, connectQoreX, type ConnectedWallet } from "./lib/chain/qorex.js";
import {
  createEncryptedCase,
  createOrganisationSession,
  decryptCase,
  verifyReporterReceipt,
  type OrganisationSession,
} from "./lib/crypto/sealine.js";
import { sha256Hex, shortHash } from "./lib/encoding.js";
import type { EncryptedCase, ReportPayload } from "./lib/model.js";
import { scanEthereumAddress, type RadarFinding } from "./lib/radar/ethereum.js";
import { loadCases, saveCase, updateCase } from "./lib/storage/cases.js";

type View = "radar" | "report" | "inbox" | "timeline" | "settings";
type BusyAction = "connect" | "setup" | "submit" | "decrypt" | "ack" | null;

const emptyReport = {
  targetAddress: "",
  exposure: "",
  summary: "",
  recommendation: "Rotate exposed ECDSA authority to a post-quantum protected control path.",
};

export function App(): JSX.Element {
  const [view, setView] = useState<View>("radar");
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [organisation, setOrganisation] = useState<OrganisationSession | null>(null);
  const [cases, setCases] = useState<EncryptedCase[]>(() => loadCases());
  const [form, setForm] = useState(emptyReport);
  const [receiptCode, setReceiptCode] = useState("");
  const [latestCase, setLatestCase] = useState<EncryptedCase | null>(null);
  const [selectedCase, setSelectedCase] = useState<EncryptedCase | null>(null);
  const [decrypted, setDecrypted] = useState<ReportPayload | null>(null);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [error, setError] = useState("");

  const stats = useMemo(() => ({
    open: cases.filter((item) => !item.acknowledgedAt).length,
    acknowledged: cases.filter((item) => item.acknowledgedAt).length,
  }), [cases]);

  async function connect(): Promise<void> {
    setBusy("connect");
    setError("");
    try {
      setWallet(await connectQoreX());
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }

  function setupOrganisation(): void {
    if (!wallet) return;
    setBusy("setup");
    setError("");
    try {
      setOrganisation(createOrganisationSession(wallet.address));
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }

  async function submitReport(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!wallet || !organisation) {
      setError("Connect QoreX and initialise the demo organisation in Settings first.");
      return;
    }
    setBusy("submit");
    setError("");
    try {
      const { record, receiptCode: code } = await createEncryptedCase(organisation, {
        ...form,
        createdAt: new Date().toISOString(),
      });
      const anchor = await anchorHash(wallet, "report", record.reportHash);
      const committed = { ...record, submissionTxHash: anchor.txHash };
      setCases(saveCase(committed));
      setLatestCase(committed);
      setReceiptCode(code);
      setForm(emptyReport);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }

  function openCase(record: EncryptedCase): void {
    setSelectedCase(record);
    setDecrypted(null);
    setError("");
  }

  function decryptSelected(): void {
    if (!selectedCase || !organisation) return;
    setBusy("decrypt");
    setError("");
    try {
      setDecrypted(decryptCase(selectedCase, organisation.officerKeys));
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }

  async function acknowledgeSelected(): Promise<void> {
    if (!selectedCase || !wallet) return;
    setBusy("ack");
    setError("");
    try {
      const acknowledgedAt = new Date().toISOString();
      const acknowledgementHash = await sha256Hex(`ack:${selectedCase.reportHash}:${acknowledgedAt}`);
      const anchor = await anchorHash(wallet, "ack", acknowledgementHash);
      const next = updateCase(selectedCase.id, {
        acknowledgedAt,
        acknowledgementTxHash: anchor.txHash,
      });
      setCases(next);
      setSelectedCase(next.find((item) => item.id === selectedCase.id) ?? null);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }

  function reportRadarFinding(finding: RadarFinding): void {
    const exposedControllers = finding.controllers.filter((controller) => controller.publicKeyExposed);
    const authority = exposedControllers.length > 0
      ? `${exposedControllers.length} exposed ECDSA controller${exposedControllers.length === 1 ? "" : "s"}`
      : finding.kind !== "Contract" && finding.publicKeyExposed
        ? "Recoverable ECDSA public key"
        : finding.implementation
          ? "Upgradeable proxy authority"
          : "Ethereum authority review";
    setForm({
      targetAddress: finding.address,
      exposure: `${finding.balanceEth} ETH; ${authority}`,
      summary: `${finding.rating} risk (${finding.score}/100). ${finding.evidence.join(" ")}`,
      recommendation: "Rotate exposed ECDSA authority to a post-quantum protected control path.",
    });
    setLatestCase(null);
    setReceiptCode("");
    setView("report");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView("radar")}>
          <span className="brand-mark" aria-hidden="true"><i /><i /></span>
          <span className="brand-copy"><strong>Sealine</strong><small>Responsible disclosure</small></span>
        </button>
        <nav>
          <NavButton active={view === "radar"} onClick={() => setView("radar")}>Radar</NavButton>
          <NavButton active={view === "report"} onClick={() => setView("report")}>Report</NavButton>
          <NavButton active={view === "inbox"} onClick={() => setView("inbox")}>Inbox <b>{stats.open}</b></NavButton>
          <NavButton active={view === "timeline"} onClick={() => setView("timeline")}>Timeline</NavButton>
          <NavButton active={view === "settings"} onClick={() => setView("settings")}>Settings</NavButton>
        </nav>
        <button className="wallet-pill" onClick={connect} disabled={busy === "connect"}>
          <span className={wallet ? "dot live" : "dot"} />
          {wallet ? shortHash(wallet.address) : "Connect QoreX"}
        </button>
      </header>

      <main className="page">
        {view === "radar" && <RadarView onReport={reportRadarFinding} />}
        {view === "report" && (
          <ReportView
            ready={Boolean(wallet && organisation)}
            form={form}
            setForm={setForm}
            onSubmit={submitReport}
            busy={busy === "submit"}
            latestCase={latestCase}
            receiptCode={receiptCode}
            onSetup={() => setView("settings")}
          />
        )}
        {view === "inbox" && (
          <InboxView
            cases={cases}
            selected={selectedCase}
            decrypted={decrypted}
            receiptValid={selectedCase ? verifyReporterReceipt(selectedCase) : false}
            onOpen={openCase}
            onDecrypt={decryptSelected}
            onAcknowledge={acknowledgeSelected}
            busy={busy}
            organisationReady={Boolean(organisation)}
          />
        )}
        {view === "timeline" && <TimelineView cases={cases} />}
        {view === "settings" && (
          <SettingsView
            wallet={wallet}
            organisation={organisation}
            onConnect={connect}
            onSetup={setupOrganisation}
            busy={busy}
            caseCount={cases.length}
          />
        )}
        {error && <div className="error-banner" role="alert">{error}</div>}
      </main>
      <footer className="app-footer">
        <span><i className="footer-live" /> Diana testnet</span>
        <span>Client-side encryption</span>
        <span>Only hashes reach the chain</span>
      </footer>
    </div>
  );
}

function RadarView({ onReport }: { onReport: (finding: RadarFinding) => void }): JSX.Element {
  const [address, setAddress] = useState("");
  const [finding, setFinding] = useState<RadarFinding | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");

  async function scan(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setScanning(true);
    setScanError("");
    setFinding(null);
    try {
      setFinding(await scanEthereumAddress(address));
    } catch (reason) {
      setScanError(messageOf(reason));
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="radar-page">
      <section className="radar-hero">
        <div className="hero-status"><span>LIVE ETHEREUM READ</span><span>QORECHAIN PROOF</span></div>
        <p className="kicker">QUANTUM EXPOSURE RADAR</p>
        <h1>See what Q‑Day can see.</h1>
        <p>Check whether an address has revealed its ECDSA public key, controls an upgradeable contract, and still holds value.</p>
        <form className="radar-search" onSubmit={scan}>
          <input aria-label="Ethereum address" required placeholder="Paste an Ethereum address — 0x…" value={address} onChange={(event) => setAddress(event.target.value)} />
          <button className="primary" disabled={scanning}>{scanning ? "Scanning Ethereum…" : "Scan address"}</button>
        </form>
        <p className="radar-note">Read-only scan through a public Ethereum RPC. No wallet connection required.</p>
        {scanError && <div className="inline-error" role="alert">{scanError}</div>}
      </section>

      {!finding && !scanning && (
        <section className="radar-empty">
          <div><span>01</span><strong>Signature exposure</strong><p>Outgoing transactions make an ECDSA public key recoverable.</p></div>
          <div><span>02</span><strong>Control paths</strong><p>Common proxy, owner and admin authorities are inspected.</p></div>
          <div><span>03</span><strong>Value at risk</strong><p>Live ETH balance is combined into one explainable score.</p></div>
        </section>
      )}

      {finding && (
        <section className="radar-result">
          <div className="score-panel">
            <span className="scan-complete"><i /> Scan complete</span>
            <div className={`score-ring rating-${finding.rating.toLowerCase()}`}><strong>{finding.score}</strong><span>/100</span></div>
            <p className="kicker">{finding.rating.toUpperCase()} RISK</p>
            <h2>{finding.headline}</h2>
            <code>{finding.address}</code>
            <button className="primary" onClick={() => onReport(finding)}>Report privately →</button>
          </div>
          <div className="evidence-panel">
            <div className="radar-metrics">
              <RadarMetric label="ETH at risk" value={`${finding.balanceEth} ETH`} />
              <RadarMetric label="Address type" value={finding.kind} />
              <RadarMetric label="Outgoing txs" value={finding.transactionCount.toLocaleString()} />
            </div>
            <div className="exposure-status">
              <span className={`pill ${finding.publicKeyExposed ? "danger" : "success"}`}>
                {finding.kind !== "Contract" ? finding.publicKeyExposed ? "Public key exposed" : "Public key not yet exposed" : "Contract bytecode detected"}
              </span>
              {finding.delegationTarget && <span className="pill warning">EIP‑7702 delegated EOA</span>}
              {finding.implementation && <span className="pill warning">ERC‑1967 proxy detected</span>}
            </div>
            <h3>Why this score</h3>
            <ul className="evidence-list">{finding.evidence.map((item) => <li key={item}>{item}</li>)}</ul>
            {finding.delegationTarget && (
              <div className="delegation-target"><span>Delegates execution to</span><code>{finding.delegationTarget}</code></div>
            )}
            {finding.controllers.length > 0 && (
              <div className="controller-list">
                <h3>Administrative control</h3>
                {finding.controllers.map((controller) => (
                  <div key={controller.address} className="controller-row">
                    <span><strong>{controller.source}</strong><code>{controller.address}</code></span>
                    <b className={controller.publicKeyExposed ? "risk-text" : "safe-text"}>{controller.kind}{controller.publicKeyExposed ? " · exposed" : ""}</b>
                  </div>
                ))}
              </div>
            )}
            <p className="limitation-copy">Radar detects standard on-chain signals. Custom access-control logic and token balances require deeper indexing and are not included in this score.</p>
          </div>
        </section>
      )}
    </div>
  );
}

function RadarMetric({ label, value }: { label: string; value: string }): JSX.Element {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}

function ReportView({ ready, form, setForm, onSubmit, busy, latestCase, receiptCode, onSetup }: {
  ready: boolean;
  form: typeof emptyReport;
  setForm: React.Dispatch<React.SetStateAction<typeof emptyReport>>;
  onSubmit: (event: React.FormEvent) => void;
  busy: boolean;
  latestCase: EncryptedCase | null;
  receiptCode: string;
  onSetup: () => void;
}): JSX.Element {
  if (latestCase && receiptCode) {
    return (
      <section className="receipt-layout">
        <div className="success-orb">✓</div>
        <p className="kicker">REPORT SEALED</p>
        <h1>Your proof is ready.</h1>
        <p className="muted centered">The plaintext never left this browser. Only its ciphertext is stored locally; its hash is anchored on Diana.</p>
        <div className="receipt-card">
          <LabelValue label="Receipt code" value={receiptCode} prominent />
          <LabelValue label="Report hash" value={latestCase.reportHash} />
          <LabelValue label="Submission transaction" value={latestCase.submissionTxHash ?? "Pending"} />
          <LabelValue label="Anonymous receipt signature" value={latestCase.receipt.signer} />
        </div>
        <p className="warning-copy">Save the receipt code. It is the reporter’s only credential.</p>
      </section>
    );
  }

  return (
    <div className="report-grid">
      <section className="hero-copy">
        <p className="kicker">PRIVATE DISCLOSURE</p>
        <h1>Tell them before Q‑Day does.</h1>
        <p>Seal a quantum-exposure finding to the organisation’s officer key, then anchor proof that it existed.</p>
        <div className="trust-list">
          <span>● Encrypted in your browser</span>
          <span>● Fresh anonymous receipt key</span>
          <span>● Hybrid anchor on QoreChain</span>
        </div>
      </section>
      <form className="form-card" onSubmit={onSubmit}>
        {!ready && (
          <button type="button" className="setup-callout" onClick={onSetup}>
            Initialise the demo organisation first →
          </button>
        )}
        <Field label="Exposed address">
          <input required placeholder="0x… or qor1…" value={form.targetAddress} onChange={(event) => setForm((value) => ({ ...value, targetAddress: event.target.value }))} />
        </Field>
        <Field label="Value or authority at risk">
          <input required placeholder="$4.2M treasury / proxy admin" value={form.exposure} onChange={(event) => setForm((value) => ({ ...value, exposure: event.target.value }))} />
        </Field>
        <Field label="Finding">
          <textarea required rows={5} placeholder="Describe the exposed key and evidence…" value={form.summary} onChange={(event) => setForm((value) => ({ ...value, summary: event.target.value }))} />
        </Field>
        <Field label="What to fix first">
          <textarea required rows={3} value={form.recommendation} onChange={(event) => setForm((value) => ({ ...value, recommendation: event.target.value }))} />
        </Field>
        <button className="primary" disabled={!ready || busy}>{busy ? "Encrypting and anchoring…" : "Seal report privately"}</button>
        <p className="form-note">Testnet operator relay approval is required to anchor the hash. It does not receive plaintext.</p>
      </form>
    </div>
  );
}

function InboxView({ cases, selected, decrypted, receiptValid, onOpen, onDecrypt, onAcknowledge, busy, organisationReady }: {
  cases: EncryptedCase[];
  selected: EncryptedCase | null;
  decrypted: ReportPayload | null;
  receiptValid: boolean;
  onOpen: (record: EncryptedCase) => void;
  onDecrypt: () => void;
  onAcknowledge: () => void;
  busy: BusyAction;
  organisationReady: boolean;
}): JSX.Element {
  return (
    <div>
      <PageTitle kicker="OWNER INBOX" title="Sealed reports" subtitle="Ciphertext is stored off-chain. Decryption happens only in this browser session." />
      <div className="inbox-grid">
        <div className="case-list">
          {cases.length === 0 && <EmptyState title="No reports yet" copy="Submit a report to see the encrypted case appear here." />}
          {cases.map((record) => (
            <button key={record.id} className={`case-row ${selected?.id === record.id ? "selected" : ""}`} onClick={() => onOpen(record)}>
              <span className={`case-status ${record.acknowledgedAt ? "done" : "new"}`} />
              <span><strong>{record.targetAddress}</strong><small>{new Date(record.submittedAt).toLocaleString()}</small></span>
              <code>{record.id}</code>
            </button>
          ))}
        </div>
        <section className="detail-panel">
          {!selected && <EmptyState title="Select a sealed report" copy="Technical details stay hidden until you need them." />}
          {selected && !decrypted && (
            <div className="locked-state">
              <span className="lock-icon">◇</span>
              <p className="kicker">ENCRYPTED CASE {selected.id}</p>
              <h2>Officer access required</h2>
              <p>{organisationReady ? "The in-memory officer key can open this envelope." : "Initialise the organisation in Settings to restore officer access."}</p>
              <button className="primary" onClick={onDecrypt} disabled={!organisationReady || busy === "decrypt"}>{busy === "decrypt" ? "Decrypting…" : "Decrypt in this browser"}</button>
            </div>
          )}
          {selected && decrypted && (
            <div className="decrypted-case">
              <div className="status-line"><span className="pill success">Decrypted locally</span><span className={`pill ${receiptValid ? "success" : "danger"}`}>{receiptValid ? "Receipt signature valid" : "Receipt invalid"}</span></div>
              <h2>{decrypted.exposure}</h2>
              <p className="address-line">{decrypted.targetAddress}</p>
              <h3>Finding</h3><p>{decrypted.summary}</p>
              <h3>What to fix first</h3><p>{decrypted.recommendation}</p>
              <details><summary>Technical proof</summary><code>{selected.reportHash}</code><code>{selected.submissionTxHash}</code></details>
              <button className="primary" onClick={onAcknowledge} disabled={Boolean(selected.acknowledgedAt) || busy === "ack"}>{selected.acknowledgedAt ? "Acknowledged" : busy === "ack" ? "Anchoring acknowledgement…" : "Acknowledge and anchor"}</button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function TimelineView({ cases }: { cases: EncryptedCase[] }): JSX.Element {
  return (
    <div>
      <PageTitle kicker="CASE TIMELINE" title="Who responded—and who did not" subtitle="Seven days to acknowledge. Ninety days to provide feedback." />
      <div className="timeline-stack">
        {cases.length === 0 && <EmptyState title="No active timelines" copy="A timeline starts when a sealed report is anchored." />}
        {cases.map((record) => {
          const now = Date.now();
          const acknowledgementMissed = !record.acknowledgedAt && now > Date.parse(record.acknowledgementDueAt);
          return (
            <article className="timeline-card" key={record.id}>
              <div className="timeline-head"><span>Case {record.id}</span><strong>{record.targetAddress}</strong></div>
              <TimelineEvent label="Submitted" date={record.submittedAt} state="done" />
              <TimelineEvent label="Acknowledgement" date={record.acknowledgedAt ?? record.acknowledgementDueAt} state={record.acknowledgedAt ? "done" : acknowledgementMissed ? "missed" : "pending"} />
              <TimelineEvent label="Feedback due" date={record.feedbackDueAt} state="pending" />
            </article>
          );
        })}
      </div>
    </div>
  );
}

function SettingsView({ wallet, organisation, onConnect, onSetup, busy, caseCount }: {
  wallet: ConnectedWallet | null;
  organisation: OrganisationSession | null;
  onConnect: () => void;
  onSetup: () => void;
  busy: BusyAction;
  caseCount: number;
}): JSX.Element {
  return (
    <div>
      <PageTitle kicker="ORGANISATION" title="Keys, officers and storage" subtitle="Private material remains in this browser session. Public proofs go to Diana." />
      <div className="settings-grid">
        <section className="settings-card">
          <div className="setting-head"><span className="setting-icon">Q</span><div><h2>QoreX operator relay</h2><p>{wallet ? wallet.address : "Not connected"}</p></div></div>
          <button className="secondary" onClick={onConnect} disabled={busy === "connect"}>{wallet ? "Reconnect" : "Connect QoreX"}</button>
        </section>
        <section className="settings-card">
          <div className="setting-head"><span className="setting-icon">◇</span><div><h2>Primary officer</h2><p>{organisation ? "ML-KEM-1024 + X25519 ready" : "No session key"}</p></div></div>
          <button className="secondary" onClick={onSetup} disabled={!wallet || busy === "setup"}>{organisation ? "Rotate session" : "Initialise organisation"}</button>
        </section>
        <section className="settings-card metric"><span>Group epoch</span><strong>{organisation ? organisation.epochManager.epoch.toString() : "—"}</strong><small>Rotates when membership changes</small></section>
        <section className="settings-card metric"><span>Encrypted cases</span><strong>{caseCount}</strong><small>Ciphertext-only local demo store</small></section>
      </div>
      <div className="honesty-note"><strong>Demo storage boundary</strong><p>Encrypted blobs and public metadata are stored in this browser’s local storage. Production needs an authenticated blob service and encrypted officer-key backup. Plaintext and secret keys are never persisted.</p></div>
    </div>
  );
}

function NavButton({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }): JSX.Element {
  return <button className={active ? "nav-active" : ""} onClick={onClick}>{children}</button>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function PageTitle({ kicker, title, subtitle }: { kicker: string; title: string; subtitle: string }): JSX.Element {
  return <header className="page-title"><p className="kicker">{kicker}</p><h1>{title}</h1><p>{subtitle}</p></header>;
}

function LabelValue({ label, value, prominent = false }: { label: string; value: string; prominent?: boolean }): JSX.Element {
  return <div className={`label-value ${prominent ? "prominent" : ""}`}><span>{label}</span><code>{value}</code></div>;
}

function EmptyState({ title, copy }: { title: string; copy: string }): JSX.Element {
  return <div className="empty-state"><span>○</span><h3>{title}</h3><p>{copy}</p></div>;
}

function TimelineEvent({ label, date, state }: { label: string; date: string; state: "done" | "pending" | "missed" }): JSX.Element {
  return <div className={`timeline-event ${state}`}><span className="event-dot" /><div><strong>{label}</strong><small>{new Date(date).toLocaleString()}</small></div><b>{state === "done" ? "Complete" : state === "missed" ? "Missed" : "Pending"}</b></div>;
}

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}
