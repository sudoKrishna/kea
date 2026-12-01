"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./puzzle.module.css";

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const agents = {
  deepseek: { name: "DeepSeek", role: "Crate A", color: "#75a1ff", mark: "D" },
  groq: { name: "Groq", role: "Crate B", color: "#ffad72", mark: "G" },
  cerebras: { name: "Cerebras", role: "Lever", color: "#d0a3ff", mark: "C" },
  cohere: { name: "Cohere", role: "Manual plate", color: "#69e7bf", mark: "O" },
};
type Provider = keyof typeof agents;
type Point = { x: number; y: number };
type Room = {
  tiles: string[];
  agents: { provider: Provider; position: Point; escaped: boolean }[];
  crates: { id: string; position: Point; target: Point; ready: boolean }[];
  unlocked: boolean;
  plateHeld: boolean;
  round: number;
};
type Status = "ready" | "running" | "paused" | "solved" | "exhausted";
type Decision = {
  provider: Provider; model: string; round: number; action: string;
  message: string; unavailable: boolean; latencyMs: number;
};
type Resolved = {
  round: number;
  moves: { provider: Provider; action: string; message: string; outcome?: string }[];
};
type Event =
  | { type: "state"; status: Status; maxRounds: number; room: Room }
  | { type: "thinking"; provider: Provider; model: string; round: number }
  | ({ type: "decision" } & Decision)
  | ({ type: "resolved" } & Resolved);

const tiles: Record<string, string> = {
  "#": "Wall", ".": "Floor", a: "Crate A plate", b: "Crate B plate",
  L: "Lever", P: "Manual pressure plate", E: "Exit",
};

export default function PuzzlePage() {
  const socket = useRef<WebSocket | null>(null);
  const [connection, setConnection] = useState<"connecting" | "online" | "offline">("connecting");
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [state, setState] = useState<Extract<Event, { type: "state" }> | null>(null);
  const [decisions, setDecisions] = useState<Partial<Record<Provider, Decision>>>({});
  const [thinking, setThinking] = useState<Partial<Record<Provider, string>>>({});
  const [history, setHistory] = useState<Resolved[]>([]);

  useEffect(() => {
    const url = new URL("/api/v1/puzzle/live", api);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const client = new WebSocket(url);
    socket.current = client;

    client.onopen = () => setConnection("online");
    client.onclose = () => setConnection("offline");
    client.onerror = () => setConnection("offline");
    client.onmessage = ({ data }) => {
      const event = JSON.parse(data) as Event;
      switch (event.type) {
        case "state":
          setState(event);
          if (event.status !== "running") setThinking({});
          if (event.status === "ready") {
            setDecisions({});
            setHistory([]);
          }
          break;
        case "thinking":
          setThinking(previous => ({ ...previous, [event.provider]: event.model }));
          break;
        case "decision":
          setThinking(previous => ({ ...previous, [event.provider]: undefined }));
          setDecisions(previous => ({ ...previous, [event.provider]: event }));
          break;
        case "resolved":
          setHistory(previous => [event, ...previous]);
          break;
      }
    };

    return () => {
      client.onopen = client.onclose = client.onerror = client.onmessage = null;
      client.close();
      socket.current = null;
    };
  }, [connectionAttempt]);

  const room = state?.room;
  const status = state?.status;
  const escaped = room?.agents.filter(agent => agent.escaped).length ?? 0;
  const running = status === "running" && connection === "online";
  const ended = status === "solved" || status === "exhausted";
  const send = (command: "start" | "stop" | "reset") => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(command);
  };

  function reconnect() {
    setConnection("connecting");
    setConnectionAttempt(attempt => attempt + 1);
  }

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}><span aria-hidden="true">K</span> Kea</Link>
        <nav aria-label="Workspace"><Link href="/workspace">Evaluations</Link><Link href="/puzzle" aria-current="page">Puzzle Lab</Link></nav>
        <div className={styles.connection} data-online={connection === "online"}>
          <i aria-hidden="true" />{connection === "online" ? "Live socket" : connection === "connecting" ? "Connecting" : "Disconnected"}
        </div>
      </header>

      <div className={styles.content}>
        <div className={styles.intro}>
          <div>
            <h1>The High Exit</h1>
            <p>Four agents share one room. Start the run and watch them find a way out.</p>
          </div>
          <div className={styles.controls}>
            {connection === "offline" ? <button className={styles.primary} onClick={reconnect}>Reconnect</button> : <>
              <button className={styles.secondary} onClick={() => send("reset")} disabled={connection !== "online" || status === "ready"}>Reset</button>
              {running ? <button className={styles.primary} onClick={() => send("stop")}>Pause run</button> :
                <button className={styles.primary} onClick={() => send("start")} disabled={connection !== "online" || !state || ended}>
                  <span aria-hidden="true">▶</span> {status === "paused" ? "Resume run" : "Start run"}
                </button>}
            </>}
          </div>
        </div>

        <div className={styles.layout}>
          <section className={styles.roomPanel} aria-labelledby="room-heading">
            <div className={styles.panelHead}>
              <h2 id="room-heading">Live room</h2>
              <span>Round {room?.round ?? 0} / {state?.maxRounds ?? 14}</span>
            </div>
            <div className={styles.roomBody}>
              {room ? <Board room={room} /> : <div className={styles.connectingBoard}>Waiting for the room connection…</div>}
              <div className={styles.legend}>
                <span><i className={styles.legendCrate} /> Crate</span>
                <span><i className={styles.legendPlate} /> Pressure plate</span>
                <span><i className={styles.legendExit} /> Exit</span>
              </div>
            </div>
            <div className={styles.status} aria-live="polite">
              <strong>{status === "solved" ? "Room cleared" : status === "exhausted" ? "Round limit reached" : room?.unlocked ? "Exit unlocked" : "Exit locked"}</strong>
              <p>{connection === "offline" ? "Reconnect to start a fresh room." : status === "solved" ? "All four agents escaped." : `${escaped} of 4 agents escaped`}</p>
            </div>
          </section>

          <section className={styles.agentPanel} aria-labelledby="agents-heading">
            <div className={styles.panelHead}><h2 id="agents-heading">Agent radio</h2><span>{running ? "Streaming" : "Standby"}</span></div>
            {(Object.keys(agents) as Provider[]).map(provider => {
              const agent = agents[provider];
              const decision = decisions[provider];
              const pendingModel = thinking[provider];
              const left = room?.agents.find(item => item.provider === provider)?.escaped;
              return (
                <article key={provider} className={styles.agentCard} style={{ "--agent-color": agent.color } as CSSProperties}>
                  <span aria-hidden="true" className={styles.avatar}>{agent.mark}</span>
                  <div>
                    <div className={styles.agentTitle}><h3>{agent.name}</h3><span>{agent.role}</span></div>
                    {(pendingModel || decision) && <p className={styles.model}>{pendingModel ?? decision?.model}</p>}
                    <p className={styles.radio}>{pendingModel ? "Choosing an action…" : decision?.message ?? "Waiting for the run to start."}</p>
                    {decision && !pendingModel && <p className={styles.action}>{decision.unavailable ? "Unavailable" : decision.action} · {(decision.latencyMs / 1000).toFixed(1)}s</p>}
                  </div>
                  <span className={styles.agentState} data-thinking={Boolean(pendingModel)}>{left ? "Escaped" : pendingModel ? "Thinking" : decision ? "Responded" : "Ready"}</span>
                </article>
              );
            })}
          </section>
        </div>

        <div className={styles.details}>
          <section className={styles.detailPanel} aria-labelledby="objectives-heading">
            <h2 id="objectives-heading">Door circuit</h2>
            <ul className={styles.objectives}>
              <Objective ready={room?.crates.find(crate => crate.id === "A")?.ready} name="Crate A on its plate" />
              <Objective ready={room?.crates.find(crate => crate.id === "B")?.ready} name="Crate B on its plate" />
              <Objective ready={room?.plateHeld || room?.unlocked} name="Cohere activated the manual plate" />
              <Objective ready={room?.unlocked} name="Cerebras has pulled the lever" />
            </ul>
          </section>
          <section className={styles.detailPanel} aria-labelledby="activity-heading">
            <h2 id="activity-heading">Round log</h2>
            <div className={styles.history}>
              {history.length === 0 && <p>Completed rounds appear here.</p>}
              {history.map(entry => (
                <details key={entry.round}>
                  <summary>Round {entry.round}</summary>
                  <ul>{entry.moves.map(move => (
                    <li key={move.provider}><strong>{agents[move.provider].name}</strong> · {move.action}{move.outcome && ` · ${move.outcome}`}</li>
                  ))}</ul>
                </details>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function Objective({ ready, name }: { ready?: boolean; name: string }) {
  return <li data-ready={Boolean(ready)}><span aria-hidden="true">{ready ? "✓" : "○"}</span>{name}</li>;
}

function Board({ room }: { room: Room }) {
  const columns = room.tiles[0]!.length;
  const rows = room.tiles.length;
  function position(point: Point) {
    return { left: `${((point.x + 0.5) / columns) * 100}%`, top: `${((point.y + 0.5) / rows) * 100}%` };
  }
  return (
    <div className={styles.board} aria-label="Live top-down puzzle board">
      <div className={styles.tileGrid} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {room.tiles.map((row, y) => [...row].map((tile, x) => (
          <div key={`${x},${y}`} className={styles.tile} data-tile={tile} data-active={
            tile === "E" ? room.unlocked : tile === "P" ? room.plateHeld : tile === "L" ? room.unlocked : false
          } title={tiles[tile]}>
            {tile === "a" ? "A" : tile === "b" ? "B" : tile === "L" ? "⚡" : tile === "P" ? "◎" : tile === "E" ? "EXIT" : ""}
          </div>
        )))}
      </div>
      {room.crates.map(crate => <div key={crate.id} className={styles.crate} data-ready={crate.ready} style={position(crate.position)} aria-label={`Crate ${crate.id}`}>{crate.id}</div>)}
      {room.agents.filter(agent => !agent.escaped).map(({ provider, position: point }) => (
        <div key={provider} className={styles.pawn} style={{ ...position(point), "--agent-color": agents[provider].color } as CSSProperties}
          aria-label={`${agents[provider].name}, column ${point.x}, row ${point.y}`} title={agents[provider].name}>{agents[provider].mark}</div>
      ))}
    </div>
  );
}
