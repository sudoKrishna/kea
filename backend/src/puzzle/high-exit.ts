import { z } from "zod";
import type { JudgeProvider } from "../domain/evaluation.js";

type Point = { x: number; y: number };
const tiles = [
  "############",
  "#..........#",
  "#.....a..L.#",
  "#......#...#",
  "#.........E#",
  "#.....b#...#",
  "#........P.#",
  "#..........#",
  "############",
];
const directions = {
  north: { x: 0, y: -1 }, east: { x: 1, y: 0 },
  south: { x: 0, y: 1 }, west: { x: -1, y: 0 },
};
const lever = { x: 9, y: 2 };
const manualPlate = { x: 9, y: 6 };
const exit = { x: 10, y: 4 };

export const commandSchema = z.object({
  action: z.union([
    z.object({ type: z.literal("wait") }),
    z.object({ type: z.literal("walk"), x: z.number().int().min(1).max(10), y: z.number().int().min(1).max(7) }),
    z.object({ type: z.literal("push"), crate: z.enum(["A", "B"]), direction: z.enum(["north", "east", "south", "west"]) }),
    z.object({ type: z.literal("pull_lever") }),
    z.object({ type: z.literal("exit") }),
  ]),
  message: z.string().trim().min(1).max(160),
});

type Action = z.infer<typeof commandSchema>["action"];
type Agent = { provider: JudgeProvider; position: Point; escaped: boolean };
type Crate = { id: "A" | "B"; position: Point; target: Point };
type Room = ReturnType<typeof createRoom>;
export type Plan = { provider: JudgeProvider; action: Action; message: string };

export const roles: Record<JudgeProvider, string> = {
  deepseek: "Crate A", groq: "Crate B", cerebras: "Lever", cohere: "Manual plate",
};

export function createRoom() {
  const agents: Agent[] = [
    { provider: "deepseek", position: { x: 2, y: 2 }, escaped: false },
    { provider: "groq", position: { x: 2, y: 5 }, escaped: false },
    { provider: "cerebras", position: { x: 8, y: 4 }, escaped: false },
    { provider: "cohere", position: { x: 8, y: 6 }, escaped: false },
  ];
  const crates: Crate[] = [
    { id: "A", position: { x: 3, y: 2 }, target: { x: 6, y: 2 } },
    { id: "B", position: { x: 3, y: 5 }, target: { x: 6, y: 5 } },
  ];
  return { tiles, agents, crates, lever, manualPlate, exit, unlocked: false, round: 0 };
}

function same(a: Point, b: Point) { return a.x === b.x && a.y === b.y; }
function add(a: Point, b: Point) { return { x: a.x + b.x, y: a.y + b.y }; }
function isFloor(room: Room, point: Point) {
  const tile = room.tiles[point.y]?.[point.x];
  return tile !== undefined && tile !== "#" && (tile !== "E" || room.unlocked);
}

function isFree(room: Room, point: Point, actor: Agent) {
  return isFloor(room, point) &&
    !room.crates.some(crate => same(crate.position, point)) &&
    !room.agents.some(agent => agent !== actor && !agent.escaped && same(agent.position, point));
}

function nextStep(room: Room, agent: Agent, target: Point): Point | undefined {
  const queue = [{ position: agent.position, first: agent.position }];
  const visited = new Set([key(agent.position)]);
  for (const { position, first } of queue) {
    if (same(position, target)) return first;
    for (const direction of Object.values(directions)) {
      const neighbor = add(position, direction);
      const id = key(neighbor);
      const openExitIsTarget = room.unlocked && same(target, room.exit) && same(neighbor, target);
      if (visited.has(id) || (!openExitIsTarget && !isFree(room, neighbor, agent))) continue;
      visited.add(id);
      queue.push({ position: neighbor, first: same(position, agent.position) ? neighbor : first });
    }
  }
}

function key({ x, y }: Point) { return `${x},${y}`; }

export function crateReady(crate: Crate) { return same(crate.position, crate.target); }
export function plateHeld(room: Room) {
  return room.agents.some(agent => agent.provider === "cohere" && !agent.escaped && same(agent.position, room.manualPlate));
}

export function visibleRoom(room: Room) {
  return { ...room, plateHeld: plateHeld(room), crates: room.crates.map(crate => ({ ...crate, ready: crateReady(crate) })) };
}

export function applyAction(room: Room, plan: Plan): { done: boolean; outcome?: string } {
  const actor = room.agents.find(agent => agent.provider === plan.provider);
  const action = plan.action;
  if (!actor || actor.escaped || action.type === "wait") return { done: true };
  if (action.type === "exit" && !room.unlocked) return { done: true, outcome: "Exit is still locked." };

  const crate = action.type === "push" ? room.crates.find(item => item.id === action.crate) : undefined;
  const delta = action.type === "push" ? directions[action.direction] : undefined;
  if (crate && delta && ((plan.provider !== "deepseek" || crate.id !== "A") && (plan.provider !== "groq" || crate.id !== "B"))) {
    return { done: true, outcome: "Only the crate’s assigned pusher can move it." };
  }
  if (action.type === "pull_lever" && plan.provider !== "cerebras") return { done: true, outcome: "Cerebras operates the lever." };

  const target = crate && delta
    ? add(crate.position, { x: -delta.x, y: -delta.y })
    : action.type === "walk" ? action : action.type === "pull_lever" ? room.lever : room.exit;

  if (!same(actor.position, target)) {
    const next = nextStep(room, actor, target);
    if (!next) return { done: true, outcome: "Path is blocked." };
    if (isFree(room, next, actor)) actor.position = next;
    return { done: false };
  }

  if (crate && delta) {
    const destination = add(crate.position, delta);
    if (!isFree(room, destination, actor)) return { done: true, outcome: "Crate cannot move there." };
    actor.position = crate.position;
    crate.position = destination;
    return { done: true, outcome: crateReady(crate) ? `Crate ${crate.id} is on its plate.` : `Crate ${crate.id} moved.` };
  }
  if (action.type === "pull_lever") {
    if (!room.crates.every(crateReady) || !plateHeld(room)) {
      return { done: true, outcome: "The lever needs both crate plates and Cohere on the manual plate." };
    }
    room.unlocked = true;
    return { done: true, outcome: "The exit is unlocked." };
  }
  if (room.unlocked && same(actor.position, room.exit)) {
    actor.escaped = true;
    return { done: true, outcome: "Escaped." };
  }
  return { done: true, outcome: `Reached (${target.x}, ${target.y}).` };
}

export function describePlan({ action }: Plan): string {
  if (action.type === "push") return `Push crate ${action.crate} ${action.direction}`;
  if (action.type === "walk") return `Walk to (${action.x}, ${action.y})`;
  if (action.type === "pull_lever") return "Pull lever";
  return action.type === "exit" ? "Head for exit" : "Wait";
}
