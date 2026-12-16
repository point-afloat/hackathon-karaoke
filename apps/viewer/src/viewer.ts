import { type Clock } from "./clock.js";
import { KIND_LABELS, loadPreferences, move, savePreferences, toggleNever, type Draft } from "./preferences.js";
import { cardsOf, nameOfPlayer, parsePlayers, type PlayerInfo } from "./cards.js";
import { PANEL_TITLES, closedPanels, hudTexts, tokensPlate, totalTokens, onKey, togglePanel, type HudTexts, type PanelName, type PanelState } from "./hud.js";
import { actionFor, sendDebugAction, type Press } from "./debugPanel.js";
import { STRIPES_INDEX, drawScene } from "./draw.js";
import { drawTentInterior } from "./drawTentInterior.js";
import { STALL_PICTURES, drawStallInterior } from "./stallInterior.js";
import { Choir } from "./choir.js";
import { Befana, hitBefana, type BefanaFigure } from "./befana.js";
import { Musicians } from "./musician.js";
import { SIGHTING_SECONDS, foundLine, stripesSighting } from "./sighting.js";
import { FoundStripes, hitStripes } from "./stripesFound.js";
import { befanaHint, chainFor, nextStep, withCustomising, surpriseDrawing, surpriseFailed, surpriseOffer, surpriseTaken, type Chain, type SurpriseView } from "./surprise.js";
import { PREVIEW_STEPS, previewTree, treeSettingsOf } from "./treeLights.js";
import { CHOIR_AUDIENCE, CHOIR_STANDOFF, Crowd, Facings, HEIGHT, TENT, WIDTH, Walkers, stallAt, type Point } from "./layout.js";
import { LiveFeed, type Snapshot } from "./live.js";
import { askForHint, hintOffer, loadHints, refusedHint, type MyHints } from "./hints.js";
import { NOTHING_OWNED, boughtMessage, buyGood, itemIconUrl, loadGoods, refusedMessage, setWorn, shopRows, wardrobeRows, type Goods, type Me as ShopMe } from "./shop.js";
import { briefHints, briefLines, drawMyBrief, loadBriefState, rerollMyBrief, type BriefState } from "./briefs.js";
import { authView, loadAuthState, pageFor, signOut, type AuthState } from "./me.js";
import { cardCells, drawNext, loadTombolaState, prizeLine } from "./tombola.js";
import { loadAtlas, type SpriteAtlas } from "./sprites.js";
import { ElfPainter } from "./painter.js";
import { AVATAR_COLOURS, LOOKS, type Avatar } from "./avatar.js";
import { INTRO_PAGES, SETUP_FILE, SETUP_URL, clampPage, createReadyWatcher, downloadOnce, introOpensByItself, isWaiting, lastPage, loadReady, pressReady, setupNote, waitingText, type ReadyState } from "./ready.js";
import { createGuide, guideAfterCreator, guideOffered, HINTS, requestCode, type GuideState, type JoinCode } from "./guide.js";
import { DEFAULT_AVATAR, ITEMS, ITEM_LABELS, colourName, loadAvatar, opensByItself, saveAvatar, setColour, setLook, setName, swatchCss } from "./creator.js";
import { MAX_ELF_NAME } from "./avatar.js";
import { drawHead, headRect } from "./heads.js";
import { buildScene } from "./sceneModel.js";
import { Cats } from "./cats.js";
import { TENT_REGIONS, canvasPoint, click, hitTest, initialTent, inRect, type TentState } from "./tent.js";
import { parseRecording, type ViewFrame, type ViewRecording } from "./recording.js";
import { nextPosition, stockText, tickView, type TickView } from "./view.js";

const PLAY_INTERVAL_MS = 400;

// The picture of the square. Drawn once it has loaded; until then (or if it fails) the
// scene draws its own ground.
// The choir singing by the tree: its singers are viewer state (they walk), started and timed from the frame's `choir`
const choir = new Choir();
// La Befana, who comes when the market opens: viewer state like the singers, from the frame's `befana`
const befana = new Befana();
// street musicians, who play at the stalls a boost with that reason makes popular (viewer state: they walk)
const musicians = new Musicians();
// The man in the striped hat once found: his circle, sparkles and walk to the gate (viewer state, from the frame's `stripes`).
const foundStripes = new FoundStripes();
let stripesPlace: Point | undefined; // where this viewer's figure of him stands now (while he is in the picture and not found)
let stripesFindable = false; // he is on the plaza and has not been found: a click can find him
let stripesAnnounced = false; // the man in the striped hat is announced once per page
// TEMPORARY as well: a tree in every stage, stepped through with the debug panel's Tree button (-1 = the real tree); never recorded
let treePreview = -1;

const background = new Image();
background.src = "/assets/scene/background.png";
const tentInside = new Image();
tentInside.src = "/assets/scene/tent_inside.png";
// The pictures of the insides of the stalls that have one, loaded the first time the viewer steps in.
const stallInsides = new Map<number, HTMLImageElement>();
function stallInside(slot: number): HTMLImageElement | undefined {
  if (!STALL_PICTURES.has(slot)) return undefined;
  let image = stallInsides.get(slot);
  if (!image) {
    image = new Image();
    image.src = `/assets/scene/stall_inside_${slot}.png`;
    stallInsides.set(slot, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : undefined;
}
const tentInsideReady = (): boolean => tentInside.complete && tentInside.naturalWidth > 0;
const backgroundReady = (): boolean => background.complete && background.naturalWidth > 0;

// The sprites for stalls, tree, visitors and elves; the scene keeps its rectangles until they load.
let sprites: SpriteAtlas | undefined;
void loadAtlas("/assets/scene", {
  fetchJson: async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
  },
  loadImage: (url) =>
    new Promise((resolveImage, reject) => {
      const image = new Image();
      image.onload = () => resolveImage(image);
      image.onerror = () => reject(new Error(`could not load ${url}`));
      image.src = url;
    }),
}).then((atlas) => {
  sprites = atlas;
  if (!atlas) return;
  // the masks of the hat, scarf and coat of each elf, for the players' own colours
  const masks = new Image();
  masks.onload = () => {
    painter = new ElfPainter(atlas, masks, (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }));
  };
  masks.src = "/assets/scene/elf_masks.png";
});
let painter: ElfPainter | undefined;
let avatars: ReadonlyMap<string, Avatar> = new Map();

const el = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing element #${id}`);
  return found as T;
};

function fill(list: HTMLElement, rows: { text: string; className?: string }[]): void {
  list.replaceChildren(
    ...rows.map((row) => {
      const li = document.createElement("li");
      li.textContent = row.text;
      if (row.className) li.className = row.className;
      return li;
    }),
  );
}

function showError(message: string): void {
  const errorBox = el("error");
  errorBox.textContent = message;
  errorBox.hidden = false;
}

// The HUD layer: the texts of the plates and the ticker. A notice (such as a lost connection)
// takes the first line of the ticker.
let lastHud: { texts: HudTexts; notice: string | undefined } | undefined;
let sighting: string | undefined; // a line the viewer itself adds for a few seconds (the man in the striped hat), under a lost-connection notice
const refreshHud = (): void => {
  if (lastHud) applyHud(lastHud.texts, lastHud.notice);
};
// Holds a line in the first row of the ticker for SIGHTING_SECONDS, whatever else is said meanwhile (a newer one replaces it).
let sightingTimer: ReturnType<typeof setTimeout> | undefined;
function announce(line: string): void {
  sighting = line;
  refreshHud();
  if (sightingTimer) clearTimeout(sightingTimer);
  sightingTimer = setTimeout(() => {
    sighting = undefined;
    refreshHud();
  }, SIGHTING_SECONDS * 1000);
}
let foundAnnounced: string | undefined; // the find that has been announced on this page
let tokensTitle = "";
function applyHud(texts: HudTexts, notice?: string): void {
  lastHud = { texts, notice };
  notice = notice ?? sighting;
  el("clock-text").textContent = texts.clock;
  el("title-text").textContent = texts.title;
  el("badge").textContent = texts.badge;
  el("tokens-text").textContent = texts.tokens;
  el("tokens").title = tokensTitle;
  const lines = notice ? [notice, ...texts.messages.slice(-1).filter((m) => m !== notice)] : texts.messages;
  el("ticker-lines").replaceChildren(
    ...lines.map((line) => {
      const row = document.createElement("div");
      row.textContent = line;
      return row;
    }),
  );
}

// The player cards on the right: names and pictures come from the server's list, which is
// asked for again every few seconds; the activity comes from the state being shown.
let knownPlayers: PlayerInfo[] = [];
async function loadPlayers(): Promise<void> {
  try {
    const response = await fetch("/api/players");
    if (response.ok) {
      knownPlayers = parsePlayers(await response.json());
      avatars = new Map(knownPlayers.flatMap((p) => (p.elf ? [[p.id, p.elf] as const] : [])));
    }
  } catch {
    // keep the last list; the cards then show short ids
  }
}
setInterval(() => void loadPlayers(), 5000);

// A round picture of an elf's head on a canvas: the player's own elf painted in their colours, or
// the first elf as drawn when there is no avatar yet (or while the pictures load).
function elfHead(elf: Avatar | undefined): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.className = "head";
  canvas.width = 40;
  canvas.height = 40;
  const ctx = canvas.getContext("2d");
  if (!ctx || !sprites) return canvas;
  ctx.imageSmoothingEnabled = false;
  const painted = elf && painter ? painter.paint(elf) : undefined;
  if (painted) {
    drawHead(ctx, painted, headRect({ w: painted.width, h: painted.height }), 40);
    return canvas;
  }
  const look = elf && elf.look < LOOKS ? elf.look : 0;
  const frame = sprites.frames.get(`elf_${look}`);
  if (frame) drawHead(ctx, sprites.image, headRect(frame, frame), 40);
  return canvas;
}

function applyCards(view: TickView): void {
  el("cards").replaceChildren(
    ...cardsOf(view, knownPlayers).map((card) => {
      const row = document.createElement("div");
      row.className = card.active ? "card active" : "card";
      const who = document.createElement("div");
      who.className = "who";
      const name = document.createElement("b");
      name.textContent = card.name;
      const sub = document.createElement("span");
      sub.textContent = `${card.subtitle} \u00b7 ${card.coins} ${card.coins === 1 ? "coin" : "coins"}`;
      who.append(name, sub);
      const dot = document.createElement("div");
      dot.className = "dot";
      row.append(elfHead(card.elf), who, dot);
      return row;
    }),
  );
}

// The three buttons open their panel over the scene; one panel at a time.
function setupPanels(onOpen: (name: PanelName) => void = () => {}, onClose: (name: PanelName) => void = () => {}): { open: (name: PanelName) => void; close: () => void } {
  const panel = el("panel");
  let state: PanelState = closedPanels;
  const show = (next: PanelState): void => {
    const before = state.open;
    state = next;
    currentPanel = state.open;
    if (before !== undefined && before !== next.open) onClose(before);
    panel.hidden = state.open === undefined;
    if (state.open) {
      el("panel-title").textContent = PANEL_TITLES[state.open];
      onOpen(state.open);
    }
    for (const body of panel.querySelectorAll<HTMLElement>("[data-body]")) body.hidden = body.dataset.body !== state.open;
    for (const button of document.querySelectorAll<HTMLButtonElement>("#buttons button")) {
      button.setAttribute("aria-pressed", String(button.dataset.panel === state.open));
    }
  };
  for (const button of document.querySelectorAll<HTMLButtonElement>("#buttons button")) {
    button.addEventListener("click", () => show(togglePanel(state, button.dataset.panel as PanelName)));
  }
  el("panel-close").addEventListener("click", () => show(closedPanels));
  window.addEventListener("keydown", (e) => show(onKey(state, e.key)));
  return { open: (name) => show(state.open === name ? state : togglePanel(state, name)), close: () => show(closedPanels) };
}

// The steps a new player goes through after the intro: wait for the market, take La Befana's surprise (the secret brief), make an elf, then
// the join guide follows the creator. One step at a time, each only when no panel is open; a step that does not apply is not in the chain.
let currentPanel: PanelName | undefined;
let chain: Chain | undefined;
let holdsBrief = false; // the server has a brief for this player (seen in the bag or just taken), whatever the opening still asks of them
let needsBrief = false; // this player has no brief yet: La Befana gets a hint and a click takes it
let befanaPlace: Point | undefined; // where she stands now (while she is in the picture)
let befanaCalling = false; // she stands at her place and calls: a click on her takes the surprise
let marketOpenNow = true; // the market of the frame being shown is open (a day that did not wait counts as open)
let chainCreatorNeeded: (() => void) | undefined; // opens the creator (and arms the guide)
const waitingForOthers = (): boolean => readyState?.kind === "ok" && !readyState.open;

function startChain(next: Chain, openCreator: () => void): void {
  chain = next;
  needsBrief = next.surprise;
  chainCreatorNeeded = openCreator;
}

// The player took their brief, from La Befana or from the brief panel: the hint goes.
function briefTaken(): void {
  holdsBrief = true;
  needsBrief = false;
  if (chain) chain = { ...chain, surprise: false };
}

// La Befana was clicked: the surprise panel opens, with the offer (the player's click, so it is never opened by itself).
function takeSurprise(): void {
  if (currentPanel !== undefined && currentPanel !== "surprise") return;
  paintSurprise(surpriseOffer());
  panels?.open("surprise");
}

let customiseAsked = false;
let sawMarketClosed = false; // this page saw the market closed (the opening was running while the player was here)

function stepChain(): void {
  if (!marketOpenNow) sawMarketClosed = true;
  if (!chain || currentPanel !== undefined) return;
  if (!customiseAsked && sawMarketClosed && marketOpenNow) {
    customiseAsked = true; // once: a creator that was closed or saved does not come back
    chain = withCustomising(chain, sawMarketClosed, marketOpenNow);
  }
  const step = nextStep(chain, { waiting: waitingForOthers(), marketOpen: marketOpenNow });
  if (step === "creator") {
    chain = { ...chain, creator: false };
    chainCreatorNeeded?.();
  } else if (step === "done") chain = undefined;
}

// A line with the moving sign, for the brief panel.
function busyLine(text: string): HTMLElement {
  const line = document.createElement("p");
  line.className = "busy-line";
  line.append(busySign(), ` ${text}`);
  return line;
}

// A moving sign for something that takes a moment (three dots that pulse), for a screen reader a status line.
function busySign(): HTMLElement {
  const sign = document.createElement("div");
  sign.className = "busy";
  sign.setAttribute("role", "status");
  sign.setAttribute("aria-label", "Working on it");
  for (let i = 0; i < 3; i++) sign.append(document.createElement("span"));
  return sign;
}

// La Befana's panel: her words and one button; the brief is shown here to its owner only and is not kept anywhere else.
function paintSurprise(view: SurpriseView): void {
  const box = el("surprise");
  box.replaceChildren();
  const text = document.createElement("p");
  text.textContent = view.text;
  box.append(text);
  if (view.kind === "drawing") {
    box.append(busySign());
    return;
  }
  if (view.kind === "taken") {
    const list = document.createElement("dl");
    for (const line of view.lines) {
      const dt = document.createElement("dt");
      dt.textContent = line.label;
      const dd = document.createElement("dd");
      dd.textContent = line.value;
      list.append(dt, dd);
    }
    box.append(list);
  }
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = view.button;
  button.addEventListener("click", () => {
    if (view.kind === "taken") {
      void fetch("/api/brief/continue", { method: "POST" }).catch(() => {}); // she may leave once everyone has said so
      panels?.close();
      return;
    }
    paintSurprise(surpriseDrawing());
    void drawMyBrief((url, init) => fetch(url, init)).then((brief) => {
      paintSurprise(brief ? surpriseTaken(brief) : surpriseFailed());
      if (brief) {
        briefTaken();
        void showBriefs(true);
      }
    });
  });
  box.append(button);
  if (view.kind === "taken" && view.rerollsLeft !== undefined) {
    // the surprise can be swapped right here, while she is still handing them out (the server refuses it after she has left)
    const again = document.createElement("button");
    again.type = "button";
    again.textContent = `Draw another (${view.rerollsLeft} left)`;
    again.addEventListener("click", () => {
      paintSurprise(surpriseDrawing());
      void rerollMyBrief((url, init) => fetch(url, init))
        // a draw that was refused (she has left, none left) shows the brief the player still holds, as the server now reports it
        .then((brief) => brief ?? drawMyBrief((url, init) => fetch(url, init)))
        .then((brief) => {
          paintSurprise(brief ? surpriseTaken(brief) : surpriseFailed());
          void showBriefs(true);
        });
    });
    box.append(again);
  }
}

// Whether a click at p is on La Befana and takes the surprise: she is handing out the surprises (after all her calls) and this player has not taken theirs.
const onBefana = (p: Point): boolean => signedInNow && needsBrief && befanaCalling && befanaPlace !== undefined && hitBefana(p, befanaPlace);

// The hint under her feet, for a player who has not taken their surprise (in the plaza only: the interiors hide the picture of her).
function showBefanaHint(visit: BefanaFigure | undefined, inPlaza: boolean): void {
  const box = el("befana-hint");
  const text = signedInNow && inPlaza && currentPanel === undefined ? befanaHint(needsBrief, visit) : undefined;
  box.hidden = text === undefined || !visit;
  if (text === undefined || !visit) return;
  if (box.textContent !== text) box.textContent = text;
  box.style.left = `${(visit.place.x / 320) * 100}%`;
  box.style.top = `${((visit.place.y + 3) / 180) * 100}%`;
}

// What La Befana says, in a bubble above her: only while she stands there calling (a function of the visit, never stored).
function showBefanaSays(visit: BefanaFigure | undefined): void {
  const box = el("befana-says");
  const line = currentPanel === undefined ? visit?.line : undefined; // not over an open panel
  box.hidden = line === undefined;
  if (!visit || line === undefined) return;
  if (box.textContent !== line) box.textContent = line;
  box.style.left = `${(visit.place.x / 320) * 100}%`;
  box.style.top = `${((visit.place.y - 24) / 180) * 100}%`;
}

// The intro of a new player, and the waiting for the others: pages with Next, the last with "I'm ready". Pressing it tells the
// server; the market opens when every allowed player has. Until then the badge of the title says how many are ready.
let readyState: ReadyState | undefined;
let introPage = 0;
let introThen: (() => void) | undefined;
const readyWatcher = createReadyWatcher({
  fetchFn: (url, init) => fetch(url, init),
  onChange: (state) => {
    readyState = state;
    paintIntro();
    paintReadyBox();
  },
});
const waitingBadge = (): string | undefined => (readyState?.kind === "ok" && !readyState.open ? `Waiting ${readyState.ready}/${readyState.needed} ready` : undefined);

function paintIntro(): void {
  const box = el("intro");
  box.replaceChildren();
  const page = INTRO_PAGES[clampPage(introPage)]!;
  const title = document.createElement("h3");
  title.textContent = page.title;
  const text = document.createElement("p");
  text.textContent = page.text;
  const dots = document.createElement("div");
  dots.className = "dots";
  dots.textContent = `${clampPage(introPage) + 1} / ${INTRO_PAGES.length}`;
  const buttons = document.createElement("div");
  const button = (label: string, onClick: () => void, ghost = false): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (ghost) b.className = "ghost";
    b.addEventListener("click", onClick);
    return b;
  };
  if (introPage > 0) buttons.append(button("Back", () => { introPage = clampPage(introPage - 1); paintIntro(); }, true));
  if (!lastPage(introPage)) buttons.append(button("Next", () => { introPage = clampPage(introPage + 1); paintIntro(); }));
  else if (readyState?.kind === "ok" && readyState.you) buttons.append(button("Close", () => panels?.close()));
  else {
    buttons.append(
      button("I'm ready", () => {
        void pressReady((url, init) => fetch(url, init)).then((state) => {
          readyState = state;
          // the server took the press: the setup file follows (once per tab; nothing for a refused press)
          if (state.kind === "ok" && state.you && downloadOnce(window.sessionStorage)) startSetupDownload();
          readyWatcher.start();
          paintReadyBox();
          panels?.close(); // the elf creator follows for a new player
        });
      }),
    );
  }
  box.append(title, text, dots);
  if (readyState?.kind === "ok" && readyState.you) {
    const waiting = document.createElement("p");
    waiting.textContent = waitingText(readyState);
    box.append(waiting);
    appendSetupNote(box);
  }
  box.append(buttons);
}

// The setup file is fetched by a link click after the player's press: the browser saves it, the page never reads it. Whether the browser
// let it start cannot be seen, so the note always has the link as well.
let setupStarted = false;
function startSetupDownload(): void {
  const link = document.createElement("a");
  link.href = SETUP_URL;
  link.download = SETUP_FILE;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setupStarted = true;
  announce(`Setup file saved: open a terminal in your repository and run it (see the intro)`);
  paintIntro();
  paintReadyBox();
}

// What was saved, how to run it, and the link to get it again (or to get it at all).
function appendSetupNote(box: HTMLElement): void {
  const note = setupNote(setupStarted);
  const text = document.createElement("p");
  text.textContent = note.text;
  const link = document.createElement("a");
  link.href = note.href;
  link.download = SETUP_FILE;
  link.className = "button";
  link.textContent = note.linkText;
  box.append(text, link);
}

// In the settings: while the market waits and this player has not pressed the button, a way back to the intro.
function paintReadyBox(): void {
  const box = el("ready-box");
  box.replaceChildren();
  const show = readyState?.kind === "ok" && !readyState.open;
  box.hidden = !show;
  if (!show || readyState?.kind !== "ok") return;
  const text = document.createElement("p");
  text.textContent = waitingText(readyState);
  box.append(text);
  if (readyState.you) appendSetupNote(box);
  if (!readyState.you) {
    const again = document.createElement("button");
    again.type = "button";
    again.textContent = "Open the intro";
    again.addEventListener("click", () => {
      introPage = INTRO_PAGES.length - 1;
      paintIntro();
      panels?.open("intro");
    });
    box.append(again);
  }
}

// The "Join the market" guide: the command to copy, how to hook more repositories, the test commit, and ticks that
// come from what the server has seen (polled every 2 seconds while the guide is open).
let guideState: GuideState = { ticks: { joined: false, committed: false }, todo: 1, hint: false };
let guideCode: JoinCode | undefined;
let guideMessage = "";
let guideAfterCreatorFlag = false;
const guidePoller = createGuide({
  fetchFn: (url, init) => fetch(url, init),
  onChange: (state) => {
    guideState = state;
    paintGuide();
  },
});

function copyButton(label: string, text: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", () => {
    void navigator.clipboard?.writeText(text).then(
      () => (button.textContent = "Copied"),
      () => (button.textContent = "Select it by hand"),
    );
  });
  return button;
}

function paintGuide(): void {
  const box = el("guide");
  const step = (done: boolean | undefined, title: string, ...body: HTMLElement[]): HTMLLIElement => {
    const li = document.createElement("li");
    const tick = document.createElement("span");
    tick.className = done ? "tick done" : "tick";
    tick.textContent = done ? "\u2713" : "";
    const text = document.createElement("div");
    const h = document.createElement("h3");
    h.textContent = title;
    text.append(h, ...body);
    li.append(tick, text);
    return li;
  };
  const p = (text: string, className?: string): HTMLParagraphElement => {
    const e = document.createElement("p");
    e.textContent = text;
    if (className) e.className = className;
    return e;
  };
  const pre = (text: string): HTMLPreElement => {
    const e = document.createElement("pre");
    e.textContent = text;
    return e;
  };
  const hint = (n: 1 | 3): HTMLElement[] => {
    if (!(guideState.hint && guideState.todo === n)) return [];
    const box2 = document.createElement("div");
    box2.className = "hint";
    box2.append(...HINTS[n].map((line) => p(line)));
    return [box2];
  };

  // the simple way: one Python file with everything filled in (the token is in it, so it is for this player only and is to be deleted after the run)
  const download = document.createElement("a");
  download.href = "/hook/setup.py";
  download.download = "souk-setup.py";
  download.className = "button";
  download.textContent = "Download souk-setup.py";
  const one: HTMLElement[] = [
    p("Download the file, then open a terminal in the repository you commit in and run it from there (Python 3.14 or newer). Commits only count in a repository that has the hook:"),
    download,
    pre("python3 ~/Downloads/souk-setup.py"),
    p("Add another repository later with: python3 ~/.config/souk/souk-hook.py add-repo. On Windows use python and the full path of the file. The file holds the market's token: keep it to yourself and delete it after it has run.", "muted"),
  ];
  // the older way, for a machine that has Node
  const older = document.createElement("details");
  const olderTitle = document.createElement("summary");
  olderTitle.textContent = "Prefer Node (18 or newer)?";
  older.append(olderTitle);
  if (guideCode) {
    older.append(p("Run this in a terminal, inside a repository you commit in. The code works once and for 15 minutes."), pre(guideCode.command), copyButton("Copy", guideCode.command), copyButton("Copy for Windows PowerShell", guideCode.commandWindows));
  } else older.append(p(guideMessage || "Getting a code ...", "muted"));
  const fresh = document.createElement("button");
  fresh.type = "button";
  fresh.textContent = "New code";
  fresh.addEventListener("click", () => void loadGuideCode());
  older.append(fresh);
  one.push(older, ...hint(1));

  const list = document.createElement("ol");
  list.append(
    step(guideState.ticks.joined, "1. Join from your machine", ...one),
    step(
      guideState.ticks.committed,
      "2. Make a commit",
      p("Make a commit in the repository you ran the setup in. Your first light appears on the tree: this test commit counts."),
      pre('git commit --allow-empty -m "market test"'),
      ...hint(3),
    ),
  );
  box.replaceChildren(list);
}

async function loadGuideCode(): Promise<void> {
  guideMessage = "Getting a code ...";
  guideCode = undefined;
  paintGuide();
  const result = await requestCode((url, init) => fetch(url, init));
  if (result.ok) guideCode = result.code;
  else guideMessage = result.message;
  paintGuide();
}

function openGuide(): void {
  guideState = { ticks: { joined: false, committed: false }, todo: 1, hint: false };
  paintGuide();
  void loadGuideCode();
  guidePoller.start();
}

// The preferences of the signed-in player: the order of the task kinds and the kinds to
// never take, with the coins and stamina of their elf. Built with textContent only.
let prefsMessage = "";
async function showPreferences(draftIn?: Draft): Promise<void> {
  const box = el("prefs");
  const state = draftIn ? ({ kind: "ready", draft: draftIn } as const) : await loadPreferences((url, init) => fetch(url, init));
  box.replaceChildren();
  const heading = document.createElement("h3");
  heading.textContent = "Your elf's preferences";
  box.append(heading);
  if (state.kind !== "ready") {
    const note = document.createElement("p");
    note.textContent = state.kind === "signed-out" ? "Sign in with GitHub to choose which tasks your elf takes." : "Preferences are not available.";
    box.append(note);
    return;
  }
  const draft = state.draft;
  const meta = document.createElement("p");
  meta.className = "meta";
  meta.textContent = `Your coins ${draft.coins} \u00b7 Stamina ${draft.stamina}/100. Tasks higher up are taken first; "never" tasks are left alone.`;
  const list = document.createElement("ol");
  for (const row of draft.rows) {
    const item = document.createElement("li");
    if (row.never) item.className = "never";
    const label = document.createElement("span");
    label.textContent = KIND_LABELS[row.kind] ?? row.kind;
    const button = (text: string, aria: string, next: () => Draft): HTMLButtonElement => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.setAttribute("aria-label", `${aria}: ${KIND_LABELS[row.kind] ?? row.kind}`);
      b.addEventListener("click", () => {
        prefsMessage = "";
        void showPreferences(next());
      });
      return b;
    };
    item.append(label);
    if (!row.never) item.append(button("\u25b2", "Move up", () => move(draft, row.kind, -1)), button("\u25bc", "Move down", () => move(draft, row.kind, 1)));
    item.append(button(row.never ? "Allow" : "Never", row.never ? "Allow" : "Never take", () => toggleNever(draft, row.kind)));
    list.append(item);
  }
  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save";
  const note = document.createElement("span");
  note.textContent = ` ${prefsMessage}`;
  note.setAttribute("aria-live", "polite");
  save.addEventListener("click", () => {
    save.disabled = true;
    void savePreferences((url, init) => fetch(url, init), draft).then((result) => {
      prefsMessage = result.message;
      note.textContent = ` ${result.message}`;
      save.disabled = false; // the edits stay, whether or not the save went through
    });
  });
  box.append(meta, list, save, note);
}

// The elf creator: four looks, a colour for the hat, the scarf and the coat, a preview, and Save.
// Built with DOM calls only. `myAvatar` is what is saved; the draft is what is being edited.
let myAvatar: Avatar | undefined;
let draft: Avatar = DEFAULT_AVATAR;
let creatorMessage = "";

function paintPreview(canvas: HTMLCanvasElement, avatar: Avatar, scale: number): void {
  const frame = sprites?.frames.get(`elf_${avatar.look}`);
  const ctx = canvas.getContext("2d");
  if (!frame || !ctx || !sprites) return;
  canvas.width = Math.round(frame.dw * scale);
  canvas.height = Math.round(frame.dh * scale);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const painted = painter?.paint(avatar);
  if (painted) ctx.drawImage(painted, 0, 0, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
  else ctx.drawImage(sprites.image, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
}

function showCreator(): void {
  const box = el("creator");
  box.replaceChildren();
  const preview = document.createElement("canvas");
  preview.className = "preview";
  preview.setAttribute("aria-label", "Preview of your elf");
  paintPreview(preview, draft, 6);

  const looks = document.createElement("div");
  looks.className = "looks";
  for (let look = 0; look < LOOKS; look++) {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-pressed", String(draft.look === look));
    b.setAttribute("aria-label", `Look ${look + 1}`);
    const thumb = document.createElement("canvas");
    paintPreview(thumb, { ...draft, look }, 2);
    b.append(thumb);
    b.addEventListener("click", () => {
      draft = setLook(draft, look);
      creatorMessage = "";
      showCreator();
    });
    looks.append(b);
  }

  const rows = ITEMS.map((item) => {
    const row = document.createElement("div");
    row.className = "swatches";
    const label = document.createElement("span");
    label.textContent = ITEM_LABELS[item];
    row.append(label);
    AVATAR_COLOURS.forEach((_c, colour) => {
      const b = document.createElement("button");
      b.type = "button";
      b.style.background = swatchCss(colour);
      b.setAttribute("aria-label", `${ITEM_LABELS[item]}: ${colourName(colour)}`);
      b.setAttribute("aria-pressed", String(draft[item] === colour));
      b.addEventListener("click", () => {
        draft = setColour(draft, item, colour);
        creatorMessage = "";
        showCreator();
      });
      row.append(b);
    });
    return row;
  });

  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save my elf";
  const message = document.createElement("span");
  message.setAttribute("aria-live", "polite");
  message.textContent = ` ${creatorMessage}`;
  save.addEventListener("click", () => {
    save.disabled = true;
    void saveAvatar((url, init) => fetch(url, init), draft).then((result) => {
      creatorMessage = result.message;
      if (result.ok) {
        myAvatar = result.avatar;
        void loadPlayers(); // the cards and the market show the new elf at once
      }
      save.disabled = false; // the choices stay, whether or not the save went through
      showCreator();
    });
  });

  // the name of the elf: typed by the player, and the only name the market shows for them besides their GitHub login
  const nameRow = document.createElement("label");
  nameRow.className = "swatches";
  const nameLabel = document.createElement("span");
  nameLabel.textContent = "Name";
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.maxLength = MAX_ELF_NAME;
  nameInput.placeholder = "Name your elf (optional)";
  nameInput.autocomplete = "off";
  nameInput.value = draft.name ?? "";
  nameInput.addEventListener("input", () => {
    draft = setName(draft, nameInput.value);
    creatorMessage = "";
  });
  nameRow.append(nameLabel, nameInput);

  const choices = document.createElement("div");
  choices.className = "choices";
  choices.append(looks, ...rows, nameRow, save, message);
  const wardrobe = document.createElement("div");
  wardrobe.id = "wardrobe";
  wardrobe.className = "wardrobe";
  choices.append(wardrobe);
  box.append(preview, choices);
  wardrobeShown = "";
  if (latestView) showWardrobe(latestView);
}

// What the elf owns, as checkboxes: ticked while worn. Refreshed with every frame (the sim confirms a choice a tick later).
let latestView: TickView | undefined;
// The little picture of a good, for the shop rows and the wardrobe; gone when there is none for it.
function itemIcon(id: string): HTMLImageElement {
  const img = document.createElement("img");
  img.className = "item-icon";
  img.alt = "";
  img.src = itemIconUrl(id);
  img.addEventListener("error", () => img.remove());
  return img;
}

let wardrobeShown = "";
let askedWardrobeGoods = false;
let wardrobeNote = "";
const wearPending = new Map<string, boolean>();
function showWardrobe(view: TickView): void {
  const box = document.getElementById("wardrobe");
  if (!box || !signedInNow) return;
  if (!askedWardrobeGoods) {
    askedWardrobeGoods = true;
    void loadGoods((url, init) => fetch(url, init)).then((g) => {
      goodsList = g;
      wardrobeShown = "";
    });
  }
  findMyWorkerId();
  const worker = myWorkerId === undefined ? undefined : view.workers.find((w) => w.id === myWorkerId);
  if (!goodsList || !worker) return;
  // a choice the frames now show is no longer pending
  for (const [id, on] of [...wearPending]) if ((worker.wears ?? []).includes(id) === on) wearPending.delete(id);
  const rows = wardrobeRows(goodsList, worker.bought ?? {}, worker.wears ?? [], wearPending);
  const signature = JSON.stringify([rows, wardrobeNote]);
  if (signature === wardrobeShown) return;
  wardrobeShown = signature;
  const heading = document.createElement("div");
  heading.className = "swatches";
  heading.textContent = "Wardrobe";
  box.replaceChildren(heading);
  if (rows.length === 0) {
    const none = document.createElement("p");
    none.textContent = NOTHING_OWNED;
    box.append(none);
  }
  for (const row of rows) {
    const label = document.createElement("label");
    label.className = "swatches";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = row.worn;
    check.addEventListener("change", () => {
      const on = check.checked;
      wearPending.set(row.id, on);
      wardrobeNote = "";
      void setWorn((url, init) => fetch(url, init), row.id, on).then((result) => {
        if (!result.ok) {
          wearPending.delete(row.id);
          wardrobeNote = `Not changed: ${result.reason}`;
        }
        wardrobeShown = "";
        if (latestView) showWardrobe(latestView);
      });
    });
    label.append(check, itemIcon(row.id), ` ${row.name}`);
    box.append(label);
  }
  if (wardrobeNote) {
    const note = document.createElement("p");
    note.className = "reason";
    note.textContent = wardrobeNote;
    box.append(note);
  }
}

// Draws one position of a recording into the page.
function render(recording: ViewRecording, position: number, clock?: Clock, notice?: string): void {
  const v = tickView(recording, position);
  latestView = v;
  showWardrobe(v);
  if (signedInNow) findMyWorkerId();
  const plate = tokensPlate(v, myWorkerId, signedInNow);
  tokensTitle = plate.title;
  applyHud({ ...hudTexts(v, recording, position, clock, waitingBadge(), nameOfPlayer(knownPlayers)), tokens: plate.text }, notice);
  applyCards(v);
  el("tick").textContent = `tick ${v.tick}`;
  el("visitors").textContent = String(v.visitors);

  el("stalls").replaceChildren(
    ...v.stalls.map((s) => {
      const row = document.createElement("div");
      row.className = "stall";
      const label = document.createElement("span");
      label.textContent = `${s.shortId} ${stockText(s)}`;
      const bar = document.createElement("div");
      bar.className = "bar";
      const inner = document.createElement("div");
      inner.className = "fill";
      inner.style.width = `${Math.round(s.fraction * 100)}%`;
      bar.append(inner);
      row.append(bar, label);
      return row;
    }),
  );
  fill(el("workers"), v.workers.map((w) => ({ text: `${w.shortId} ${w.status}${w.level > 1 ? ` L${w.level}` : ""}`, className: w.status })));
  fill(
    el("tasks"),
    v.tasks.map((t) => ({
      text: `${t.shortId} ${t.type}${t.assignee ? ` -> ${t.assignee.slice(0, 4)}` : " (open)"}`,
    })),
  );
  fill(el("events"), v.events.map((text) => ({ text })));
}

// What the scene should show right now: set by the file or live code on every change.
type Selection = { recording: ViewRecording; position: number; clock: Clock | undefined };
let selection: Selection | undefined;

// Draws the scene on every animation frame for the current selection. Workers walk
// between places, so they are advanced by the frame time.
function startSceneLoop(): void {
  const canvas = el<HTMLCanvasElement>("scene");
  // Drawn in 320x180 units but on a canvas of the size it is shown at, so that text
  // is rendered at full size instead of being enlarged from tiny glyphs.
  const SCALE = 5; // 1600 by 900, like the concept art; the assets are made for it
  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const walkers = new Walkers();
  const crowd = new Crowd();
  const facings = new Facings();
  let last = performance.now();

  // Where the viewer is: on the plaza or inside the tent. Personal to this browser.
  let mode: "plaza" | "tent" | "stall" = "plaza";
  let tent: TentState = initialTent();
  let insideSlot = 0; // the stall the viewer stepped into
  // the stalls that can be entered: the open ones
  const openSlots = (): number[] => (selection ? buildScene(tickView(selection.recording, selection.position)).stalls.map((s) => s.slot) : []);

  const pointOf = (e: PointerEvent): Point => canvasPoint({ x: e.clientX, y: e.clientY }, canvas.getBoundingClientRect());

  canvas.addEventListener("pointermove", (e) => {
    const p = pointOf(e);
    const onHim = signedInNow && stripesFindable && stripesPlace !== undefined && hitStripes(p, stripesPlace);
    const hot = mode === "tent" ? hitTest(p) !== undefined : mode === "stall" ? inRect(p, TENT_REGIONS.back) : inRect(p, TENT) || stallAt(p, openSlots()) !== undefined || onHim || onBefana(p);
    canvas.style.cursor = hot ? "pointer" : "default";
  });
  canvas.addEventListener("click", (e) => {
    const p = pointOf(e as PointerEvent);
    if (mode === "plaza") {
      const slot = stallAt(p, openSlots());
      if (onBefana(p)) {
        takeSurprise();
      } else if (inRect(p, TENT)) {
        mode = "tent";
        tent = initialTent();
      } else if (slot !== undefined) {
        mode = "stall";
        insideSlot = slot;
      } else if (signedInNow && stripesFindable && stripesPlace !== undefined && hitStripes(p, stripesPlace)) {
        // found him: the server queues it and the sim decides whether it is the first (the answer is not needed)
        void fetch("/api/stripes", { method: "POST" }).catch(() => undefined);
      }
      return;
    }
    if (mode === "stall") {
      if (inRect(p, TENT_REGIONS.back)) mode = "plaza";
      return;
    }
    const region = hitTest(p);
    if (region === "back") mode = "plaza";
    else if (region) tent = click(tent, region, performance.now() / 1000);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mode !== "plaza") mode = "plaza";
  });

  const cats = new Cats();
  let lastPlaces: ReadonlyMap<string, Point> = new Map();
  const frame = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    if (selection) {
      const { recording, position } = selection;
      const view = tickView(recording, position);
      // the elves that follow the cats and are not busy with a task: where they stood in the last frame
      const busy = new Set(view.tasks.flatMap((t) => (t.assignee ? [t.assignee] : [])));
      const loverPlaces = view.workers.flatMap((w) => (w.catLover && w.status !== "releasing" && !busy.has(w.id) && lastPlaces.has(w.id) ? [lastPlaces.get(w.id)!] : []));
      const catsNow = cats.update(now / 1000, loverPlaces);
      const built = buildScene(view, new Map([...catsNow].map(([name, c]) => [name, c.place])));
      const model = treePreview >= 0 ? { ...built, tree: previewTree(treePreview, treeSettingsOf(selection.clock)) } : built;
      const targets = new Map<string, Point>(model.workers.map((w) => [w.id, w.target]));
      musicians.sync(model.stalls, view.tick, (selection.clock?.tickMs ?? 1000) / 1000, now / 1000);
      const musicianZones = musicians.zones(now / 1000);
      walkers.setZones(musicianZones);
      const places = walkers.update(targets, dt); // keeps walking while inside the tent
      lastPlaces = places;
      walkers.setClear(choir.running, CHOIR_STANDOFF);
      const visitorPlaces = crowd.update(model.visitorFigures, now / 1000, dt, choir.running ? CHOIR_AUDIENCE : undefined, musicianZones);
      const facing = facings.update(new Map<string, Point>([...places, ...visitorPlaces.map((p, i): [string, Point] => [`v${i}`, p])]));
      choir.sync(view.choir, view.tick, (selection.clock?.tickMs ?? 1000) / 1000, now / 1000);
      const singers = choir.update(now / 1000, dt);
      if (model.visitorFigures > STRIPES_INDEX) stripesPlace = visitorPlaces[STRIPES_INDEX];
      stripesFindable = model.visitorFigures > STRIPES_INDEX && !view.stripes;
      foundStripes.sync(view.stripes, view.tick, (selection.clock?.tickMs ?? 1000) / 1000, now / 1000, stripesPlace);
      const foundFigure = foundStripes.update(now / 1000, dt);
      if (!stripesAnnounced) {
        const line = stripesSighting(false, model.visitorFigures);
        if (line) {
          stripesAnnounced = true;
          announce(line);
        }
      }
      // his being found: held in the ticker too, since the plain line of the event scrolls away in a busy market
      const foundId = view.stripes ? `${view.stripes.foundBy}@${view.stripes.tick}` : undefined;
      if (foundId && foundId !== foundAnnounced) {
        foundAnnounced = foundId;
        const line = foundLine(view.stripes, view.tick, (selection.clock?.tickMs ?? 1000) / 1000, nameOfPlayer(knownPlayers));
        if (line) announce(line);
      }
      const players = musicians.update(now / 1000, dt);
      befana.sync(view.befana, view.tick, (selection.clock?.tickMs ?? 1000) / 1000, now / 1000);
      const visit = befana.update(now / 1000, dt);
      showBefanaSays(visit);
      befanaPlace = visit?.place;
      befanaCalling = visit?.handingOut === true;
      showBefanaHint(visit, mode === "plaza");
      marketOpenNow = view.market ? view.market.open : true;
      stepChain();
      if (mode !== "stall") showShop(undefined, view);
      showHintPanel(mode === "tent" && tent.fortune !== undefined, view);
      if (mode === "stall") {
        const inside = model.stalls.find((s) => s.slot === insideSlot);
        drawStallInterior(ctx, { slot: insideSlot, fraction: inside?.fraction ?? 1, boosted: inside?.boosted ?? false }, now / 1000, sprites, stallInside(insideSlot));
        const stallNow = view.stalls[insideSlot];
        showShop(stallNow ? { index: insideSlot, id: stallNow.id, stock: stallNow.stock } : undefined, view);
      } else if (mode === "tent") {
        drawTentInterior(ctx, tent, now / 1000, sprites, tentInsideReady() ? tentInside : undefined);
      } else {
        drawScene(ctx, model, { treeSettings: treeSettingsOf(selection.clock), seconds: now / 1000, workerPlaces: places, choir: singers, musicians: players, ...(foundFigure ? { stripesFound: foundFigure } : {}), ...(visit ? { befana: visit } : {}), visitorPlaces, facing, avatars, cats: catsNow, ...(painter ? { painter } : {}), ...(backgroundReady() ? { background } : {}), ...(sprites ? { sprites } : {}) });
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// A recording file: scrubber and play/pause over the whole run.
function runFile(recording: ViewRecording): void {
  const last = recording.frames.length;
  const scrubber = el<HTMLInputElement>("scrubber");
  const playButton = el<HTMLButtonElement>("play");
  scrubber.max = String(last);
  el("view").hidden = false;

  let position = 0;
  let timer: number | undefined;

  const draw = (): void => {
    scrubber.value = String(position);
    selection = { recording, position, clock: undefined };
    render(recording, position);
  };
  const pause = (): void => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    playButton.textContent = "Play";
  };
  const play = (): void => {
    if (position >= last) position = 0; // play again from the start
    playButton.textContent = "Pause";
    draw();
    timer = window.setInterval(() => {
      position = nextPosition(position, last);
      draw();
      if (position >= last) pause();
    }, PLAY_INTERVAL_MS);
  };

  playButton.addEventListener("click", () => (timer === undefined ? play() : pause()));
  scrubber.addEventListener("input", () => {
    pause();
    position = Number(scrubber.value);
    draw();
  });
  draw();
}

// The test controls, shown only when the server says it is in local test mode. The
// lists of elves and stalls follow the position being looked at.
function setupDebugPanel(): (view: TickView) => void {
  const panel = el("debug");
  const workerSelect = el<HTMLSelectElement>("dbg-worker");
  const stallSelect = el<HTMLSelectElement>("dbg-stall");
  const answer = el("dbg-answer");

  const press = async (p: Press): Promise<void> => {
    const action = actionFor(p);
    answer.textContent = action ? await sendDebugAction(action) : "Choose one first.";
  };
  const treeButton = el("dbg-tree");
  treeButton.addEventListener("click", () => {
    treePreview = treePreview + 1 >= PREVIEW_STEPS.length ? -1 : treePreview + 1;
    treeButton.textContent = treePreview < 0 ? "Tree (preview, only here)" : `Tree: ${PREVIEW_STEPS[treePreview]} (click for next)`;
  });
  el("dbg-add-worker").addEventListener("click", () => void press({ kind: "add_worker" }));
  el("dbg-remove-worker").addEventListener("click", () => void press({ kind: "remove_worker", workerId: workerSelect.value }));
  el("dbg-visitors-up").addEventListener("click", () => void press({ kind: "visitors", delta: 10 }));
  el("dbg-visitors-down").addEventListener("click", () => void press({ kind: "visitors", delta: -10 }));
  el("dbg-add-stall").addEventListener("click", () => void press({ kind: "add_stall" }));
  el("dbg-add-low-stall").addEventListener("click", () => void press({ kind: "add_stall", stock: 10 }));
  el("dbg-musician").addEventListener("click", () => void press({ kind: "musician", stallId: stallSelect.value }));
  el("dbg-boost").addEventListener("click", () => void press({ kind: "boost_stall", stallId: stallSelect.value }));
  el("dbg-choir").addEventListener("click", () => void press({ kind: "choir" }));
  el("dbg-befana").addEventListener("click", () => void press({ kind: "befana" }));
  el("dbg-stripes").addEventListener("click", () => void press({ kind: "stripes" }));
  el("dbg-open-market").addEventListener("click", () => void press({ kind: "open_market" }));
  el("dbg-first-stall").addEventListener("click", () => void press({ kind: "open_first_stall" }));
  el("dbg-weather").addEventListener("click", () => void press({ kind: "weather" }));
  el("dbg-treat").addEventListener("click", () => void press({ kind: "treat_worker", workerId: workerSelect.value }));
  el("dbg-create-task").addEventListener("click", () => void press({ kind: "create_task", stallId: stallSelect.value }));

  // Replace the options only when the lists changed, so an open menu keeps its choice.
  const fillOptions = (select: HTMLSelectElement, items: { value: string; label: string }[]): void => {
    const key = items.map((i) => i.value).join(",");
    if (select.dataset.key === key) return;
    select.dataset.key = key;
    const chosen = select.value;
    select.replaceChildren(
      ...items.map((i) => {
        const option = document.createElement("option");
        option.value = i.value;
        option.textContent = i.label;
        return option;
      }),
    );
    if (items.some((i) => i.value === chosen)) select.value = chosen;
  };

  return (view) => {
    panel.hidden = false;
    fillOptions(workerSelect, view.workers.map((w) => ({ value: w.id, label: `${w.shortId} ${w.status}` })));
    fillOptions(stallSelect, view.stalls.map((s) => ({ value: s.id, label: `stall ${s.shortId}` })));
  };
}

// A live run from the market server: follow the newest frame, or look back.
function runLive(): void {
  const feed = new LiveFeed();
  let updateDebugPanel: ((view: TickView) => void) | undefined;
  const scrubber = el<HTMLInputElement>("scrubber");
  const followButton = el<HTMLButtonElement>("follow");
  const status = el("status");
  el("play").hidden = true;
  followButton.hidden = false;
  status.hidden = false;

  const draw = (): void => {
    scrubber.max = String(feed.last);
    scrubber.value = String(feed.position);
    followButton.disabled = feed.following;
    status.className = feed.lost ? "lost" : "live";
    status.textContent = feed.lost
      ? "Connection lost. Showing what was received; reconnecting..."
      : feed.following
        ? "Live"
        : "Looking back (not following)";
    selection = { recording: feed.recording, position: feed.position, clock: feed.clock };
    render(feed.recording, feed.position, feed.clock, feed.lost ? "Connection lost. Reconnecting..." : undefined);
    if (feed.debug) {
      updateDebugPanel ??= setupDebugPanel();
      updateDebugPanel(tickView(feed.recording, feed.last)); // always the newest state: that is what actions act on
    }
  };

  scrubber.addEventListener("input", () => {
    feed.seek(Number(scrubber.value));
    draw();
  });
  followButton.addEventListener("click", () => {
    feed.follow();
    draw();
  });

  const source = new EventSource("/api/stream");
  source.addEventListener("snapshot", (message) => {
    feed.start(JSON.parse((message as MessageEvent<string>).data) as Snapshot);
    el("view").hidden = false;
    draw();
  });
  source.addEventListener("frame", (message) => {
    feed.addFrame(JSON.parse((message as MessageEvent<string>).data) as ViewFrame);
    draw();
  });
  source.onerror = () => {
    feed.connectionLost();
    draw();
    // a session that ended (12 hours) makes the stream answer 401: then the sign-in page is due
    void loadAuthState((url, init) => fetch(url, init)).then((state) => {
      if (pageFor(state) === "signin") location.reload();
    });
  };
  source.onopen = () => {
    feed.connectionRestored();
  };
}

// The account in the gear panel: the player's picture and login and a sign-out button. Signing
// in happens on the sign-in page (the poster), which shows before the market when it is needed.
// Built with DOM calls (no innerHTML), so no text is ever parsed as markup.
let signedInNow = false;
let drawMessage = "";
let drawing = false;

function showAccount(state: AuthState): void {
  const box = el("account");
  box.replaceChildren();
  const view = authView(state);
  box.hidden = view.kind !== "user";
  if (view.kind !== "user") return;
  box.append(elfHead(myAvatar));
  const name = document.createElement("strong");
  name.textContent = view.login;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = view.signOutText;
  button.addEventListener("click", () => {
    void signOut((url, init) => fetch(url, init)).then(() => location.reload());
  });
  const change = document.createElement("button");
  change.type = "button";
  change.textContent = "Change my elf";
  change.addEventListener("click", () => {
    draft = myAvatar ?? draft;
    creatorMessage = "";
    showCreator();
    panels?.open("creator");
  });
  box.append(name, change);
  if (guideOffered(state)) {
    const join = document.createElement("button");
    join.type = "button";
    join.textContent = "Join the market";
    join.addEventListener("click", () => panels?.open("guide"));
    box.append(join);
  }
  box.append(button);
}

// The player's secret brief and the riddles of the closed stalls. Everything is put in
// with textContent, so the texts are never read as markup.
async function showBriefs(signedIn: boolean): Promise<void> {
  const box = document.getElementById("briefs");
  if (!box) return;
  const state: BriefState = await loadBriefState((url, init) => fetch(url, init), signedIn);
  box.replaceChildren();
  box.hidden = state.kind === "off";
  el("brief-empty").hidden = state.kind !== "off";
  if (state.kind === "off") return;
  // a brief the server holds (also one drawn on an earlier day, or after the intro was skipped) is one the fortune teller can read
  if (state.mine !== "can-draw" && state.mine !== "signed-out") holdsBrief = true;

  const title = (text: string): HTMLElement => {
    const h = document.createElement("h2");
    h.textContent = text;
    return h;
  };
  if (state.mine === "can-draw") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Draw my secret brief";
    button.addEventListener("click", () => {
      button.replaceWith(busyLine("Drawing your brief ..."));
      void drawMyBrief((url, init) => fetch(url, init)).then((brief) => {
        if (brief) briefTaken();
        return showBriefs(true);
      });
    });
    box.append(button);
  } else if (state.mine !== "signed-out") {
    const list = document.createElement("dl");
    for (const line of briefLines(state.mine)) {
      const dt = document.createElement("dt");
      dt.textContent = line.label;
      const dd = document.createElement("dd");
      dd.textContent = line.value;
      list.append(dt, dd);
    }
    box.append(title("Your secret brief (only you can see this)"), list);
    const hints = briefHints(state.mine);
    if (hints.length > 0) {
      const section = document.createElement("section");
      section.id = "brief-hints";
      const ol = document.createElement("ol");
      for (const hint of hints) {
        const li = document.createElement("li");
        li.textContent = hint;
        ol.append(li);
      }
      section.append(title("The fortune teller's hints"), ol);
      box.append(section);
    }
    if (state.mine.kind === "pool" && state.mine.rerollsLeft > 0) {
      const again = document.createElement("button");
      again.type = "button";
      again.textContent = `Draw another (${state.mine.rerollsLeft} left)`;
      again.addEventListener("click", () => {
        again.replaceWith(busyLine("Drawing another brief ..."));
        void rerollMyBrief((url, init) => fetch(url, init)).then(() => showBriefs(true));
      });
      box.append(again);
    } else if (state.mine.kind === "pool") {
      const none = document.createElement("p");
      none.textContent = "No more draws left: this brief is yours.";
      box.append(none);
    }
  }
  if (state.riddles.length > 0) {
    const list = document.createElement("ul");
    for (const entry of state.riddles) {
      const item = document.createElement("li");
      const name = document.createElement("strong");
      name.textContent = entry.login;
      item.append(name, ` \u2014 ${entry.riddle}`);
      list.append(item);
    }
    box.append(title("Closed stalls"), list);
  }
}

// The goods of the stall the viewer stepped into, with their prices and, for a signed-in viewer with an elf, Buy buttons. Rebuilt only when
// what it shows changes (not every frame). Built with textContent only; the sim decides whether a purchase counts.
let goodsList: Goods | undefined;
let myWorkerId: string | undefined;
let shopShown = "";
let askedWorkerId = false;
let askedGoods = false;
// The signed-in viewer's own elf is found by the id the server gives with the preferences (asked once, when first needed).
function findMyWorkerId(): void {
  if (askedWorkerId || !signedInNow) return;
  askedWorkerId = true;
  void fetch("/api/preferences")
    .then((r) => (r.ok ? r.json() : undefined))
    .then((body: unknown) => {
      const id = (body as { workerId?: unknown } | undefined)?.workerId;
      if (typeof id === "string") myWorkerId = id;
      else askedWorkerId = false;
    })
    .catch(() => {
      askedWorkerId = false;
    });
}
function showShop(inside: { index: number; id: string; stock: number } | undefined, view: TickView): void {
  const box = el("shop");
  if (inside && !askedGoods) {
    askedGoods = true; // once; a failure leaves the panel out
    void loadGoods((url, init) => fetch(url, init)).then((g) => {
      goodsList = g;
    });
  }
  if (inside) findMyWorkerId();
  if (!inside || !goodsList) {
    box.hidden = true;
    shopShown = "";
    return;
  }
  const worker = myWorkerId === undefined ? undefined : view.workers.find((w) => w.id === myWorkerId);
  const me: ShopMe | undefined = worker ? { workerId: worker.id, coins: Math.floor(worker.coins), bought: worker.bought ?? {} } : undefined;
  const rows = shopRows(goodsList, inside.index, inside.stock, signedInNow, me);
  const signature = JSON.stringify([inside.id, rows, me?.coins, Math.floor(totalTokens(view))]);
  box.hidden = rows.length === 0;
  if (signature === shopShown) return;
  shopShown = signature;
  const heading = document.createElement("h3");
  heading.textContent = "Goods";
  box.replaceChildren(heading);
  if (me) {
    const coins = document.createElement("p");
    coins.className = "coins";
    coins.textContent = `Your coins: ${me.coins} (the Team Tokens at the top are everyone's together: ${Math.floor(totalTokens(view))})`;
    box.append(coins);
  }
  for (const row of rows) {
    const item = document.createElement("div");
    item.className = "good";
    const name = document.createElement("b");
    name.append(itemIcon(row.id), `${row.name} \u00b7 ${row.price} ${row.price === 1 ? "coin" : "coins"}`);
    const effect = document.createElement("span");
    effect.textContent = row.effect;
    item.append(name, effect);
    if (row.button === "buy") {
      const buy = document.createElement("button");
      buy.type = "button";
      buy.textContent = "Buy";
      buy.addEventListener("click", () => {
        buy.disabled = true;
        void buyGood((url, init) => fetch(url, init), inside.id, row.id).then((result) => {
          announce(result.ok ? boughtMessage(row.name) : refusedMessage(result.reason));
          shopShown = ""; // the next frame shows the new coins
        });
      });
      item.append(buy);
    } else if (row.button !== "none") {
      const why = document.createElement("div");
      why.className = "reason";
      why.textContent = row.button.disabled;
      item.append(why);
    }
    box.append(item);
  }
}

// The fortune teller's offer: after a click on the crystal ball a small panel asks for a hint (coins from the elf's frame, a busy sign while it
// is written) and shows the player's hints. The text is private to the player: it is only drawn here and in the brief panel, never kept anywhere else.
let myHints: MyHints | undefined;
let askedHints = false;
let hintBusy = false;
let hintNote: string | undefined;
let hintShown = "";
function showHintPanel(show: boolean, view: TickView): void {
  const box = el("hint-panel");
  if (!show || !signedInNow) {
    box.hidden = true;
    hintShown = "";
    return;
  }
  if (!askedHints) {
    askedHints = true; // once; the server also delivers a hint that was paid for and not kept
    void loadHints((url, init) => fetch(url, init)).then((h) => {
      if (h) myHints = h;
    });
  }
  findMyWorkerId();
  const worker = myWorkerId === undefined ? undefined : view.workers.find((w) => w.id === myWorkerId);
  const elf = worker ? { coins: Math.floor(worker.coins), hints: worker.hints ?? 0 } : undefined;
  const offer = hintOffer(signedInNow, holdsBrief, elf, myHints?.price);
  box.hidden = offer === undefined;
  const signature = JSON.stringify([offer, hintBusy, hintNote, myHints?.hints, elf?.coins]);
  if (signature === hintShown) return;
  hintShown = signature;
  const heading = document.createElement("h3");
  heading.textContent = "The fortune teller";
  box.replaceChildren(heading);
  if (hintBusy) {
    const line = document.createElement("p");
    line.className = "busy-line";
    line.append(busySign(), " She is gazing into the ball ...");
    box.append(line);
  } else if (offer) {
    const ask = document.createElement("button");
    ask.type = "button";
    ask.textContent = offer.label;
    if (offer.reason) {
      ask.disabled = true;
      const why = document.createElement("p");
      why.className = "reason";
      why.textContent = offer.reason;
      box.append(ask, why);
    } else {
      ask.addEventListener("click", () => {
        hintBusy = true;
        hintNote = undefined;
        void askForHint((url, init) => fetch(url, init)).then((result) => {
          hintBusy = false;
          if (result.ok) {
            myHints = result;
            void showBriefs(true); // the hint goes into the brief bag too
          } else hintNote = refusedHint(result.reason);
        });
      });
      box.append(ask);
    }
  }
  if (hintNote) {
    const note = document.createElement("p");
    note.className = "reason";
    note.textContent = hintNote;
    box.append(note);
  }
  (myHints?.hints ?? []).forEach((hint, i) => {
    const item = document.createElement("div");
    item.className = "good";
    const name = document.createElement("b");
    name.textContent = `Hint ${i + 1}`;
    const text = document.createElement("span");
    text.textContent = hint;
    item.append(name, text);
    box.append(item);
  });
}

// The tombola: drawn numbers and prizes for everyone, the own card and amendment for a
// signed-in player, and the draw button for an organizer. Text goes in with textContent.
async function showTombola(): Promise<void> {
  const box = document.getElementById("tombola");
  if (!box) return;
  const state = await loadTombolaState((url, init) => fetch(url, init), signedInNow);
  box.replaceChildren();
  box.hidden = state.kind === "off";
  el("tombola-empty").hidden = state.kind !== "off";
  if (state.kind === "off") return;

  const heading = (text: string): HTMLElement => {
    const h = document.createElement("h2");
    h.textContent = text;
    return h;
  };
  box.append(heading("Tombola"));
  if (state.mine?.organizer) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Draw next number";
    button.disabled = drawing;
    button.addEventListener("click", () => {
      drawing = true;
      button.disabled = true;
      void drawNext((url, init) => fetch(url, init)).then((message) => {
        drawing = false;
        drawMessage = message;
        void showTombola();
      });
    });
    const note = document.createElement("span");
    note.textContent = ` ${drawMessage}`;
    box.append(button, note);
  }
  const numbers = document.createElement("p");
  numbers.className = "numbers";
  state.draws.forEach((n, i) => {
    const chip = document.createElement("span");
    chip.textContent = String(n);
    if (i === state.draws.length - 1) chip.className = "latest";
    numbers.append(chip);
  });
  box.append(state.draws.length === 0 ? "No numbers drawn yet." : numbers);

  if (state.prizes.length > 0) {
    const list = document.createElement("ul");
    for (const prize of state.prizes) {
      const item = document.createElement("li");
      item.textContent = prizeLine(prize);
      list.append(item);
    }
    box.append(list);
  }
  if (state.mine) {
    const table = document.createElement("table");
    for (const row of cardCells(state.mine.card, state.draws)) {
      const tr = document.createElement("tr");
      for (const cell of row) {
        const td = document.createElement("td");
        td.textContent = String(cell.number);
        if (cell.marked) td.className = "marked";
        tr.append(td);
      }
      table.append(tr);
    }
    box.append(heading("Your card"), table);
    for (const prize of state.mine.prizes) {
      if (!prize.amendment) continue;
      const p = document.createElement("p");
      p.textContent = `Your envelope (${prize.tier}), for your eyes only: ${prize.amendment}`;
      box.append(p);
    }
  }
}

setInterval(() => void showTombola(), 5000);

let panels: { open: (name: PanelName) => void; close: () => void } | undefined;

async function main(): Promise<void> {
  const auth = await loadAuthState((url, init) => fetch(url, init));
  if (pageFor(auth) === "signin") {
    // the server wants a sign-in first: only the poster is shown and nothing of the market is asked for
    el("signin").hidden = false;
    return;
  }
  el("stage").hidden = false;
  signedInNow = auth.kind === "signed-in";
  showAccount(auth);
  void showBriefs(signedInNow);
  void showTombola();
  startSceneLoop();
  if (auth.kind === "signed-in") {
    // a player without an elf of their own is asked to make one (they may close it)
    void Promise.all([loadAvatar((url, init) => fetch(url, init)), loadReady((url, init) => fetch(url, init)), loadBriefState((url, init) => fetch(url, init), true)]).then(([state, ready, briefs]) => {
      readyState = ready;
      // everyone comes to La Befana, also a player with a brief from an earlier day (it is shown to them again); nothing to hand out when briefs are off
      const hasBrief = briefs.kind === "off";
      if (state.kind === "has") myAvatar = state.avatar;
      showAccount(auth);
      // a new player: the intro first (when the market is closed), then the elf creator, then the join guide
      const afterIntro = (): void => {
        startChain(chainFor(hasBrief, opensByItself(state)), () => {
          guideAfterCreatorFlag = guideAfterCreator(auth, state);
          draft = myAvatar ?? draft; // a player with an elf from an earlier day finds it in the creator
          showCreator();
          panels?.open("creator");
        });
      };
      paintReadyBox();
      if (isWaiting(ready)) readyWatcher.start();
      if (introOpensByItself(ready)) {
        introThen = afterIntro;
        introPage = 0;
        paintIntro();
        panels?.open("intro");
      } else afterIntro();
    });
  }
  void loadPlayers();
  panels = setupPanels(
    (name) => {
      if (name === "gear") void showPreferences();
      if (name === "brief") void showBriefs(signedInNow); // read again: always the stored brief, fresh from the server
      if (name === "guide") openGuide();
    },
    (name) => {
      if (name === "guide") guidePoller.stop();
      if (name === "surprise") el("surprise").replaceChildren(); // the brief is not kept in the page after the panel closes
      if (name === "intro" && introThen) {
        const next = introThen;
        introThen = undefined;
        setTimeout(next, 0);
      }
      // a new player's guide opens when the creator closes (saved or just closed)
      if (name === "creator" && guideAfterCreatorFlag) {
        guideAfterCreatorFlag = false;
        setTimeout(() => panels?.open("guide"), 0);
      }
    },
  );
  // Served by the market server: follow it live. Otherwise show a recording file.
  const live = await fetch("/api/state").catch(() => undefined);
  if (live?.ok) {
    runLive();
    return;
  }

  const response = await fetch("/run.json");
  if (!response.ok) {
    showError(`Could not load the recording (${response.status}).`);
    return;
  }
  const parsed = parseRecording(await response.text());
  if (!parsed.ok) {
    showError(parsed.error);
    return;
  }
  runFile(parsed.recording);
}

main().catch((error) => showError(`The viewer failed: ${String(error)}`));
