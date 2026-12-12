"use client";

import { useState } from "react";
import styles from "./overview.module.css";

const commands = {
  npm: "npm install /path/to/kea/packages/sdk",
  Bun: "bun add /path/to/kea/packages/sdk",
};

export function SetupCommand() {
  const [manager, setManager] = useState<keyof typeof commands>("npm");
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(commands[manager]);
      setStatus("Copied");
    } catch {
      setStatus("Select the command to copy it.");
    }
  }

  return (
    <div className={styles.commandPanel}>
      <div className={styles.commandOptions} role="group" aria-label="Package manager">
        {Object.keys(commands).map((option) => {
          const name = option as keyof typeof commands;
          return <button key={name} type="button" aria-pressed={name === manager} onClick={() => { setManager(name); setStatus(""); }}>{name}</button>;
        })}
      </div>
      <div className={styles.commandLine}>
        <pre><code>{commands[manager]}</code></pre>
        <button type="button" onClick={copy}>Copy</button>
      </div>
      <p role="status">{status}</p>
    </div>
  );
}
