import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, Box, Code2, Copy, Eye, EyeOff, Gamepad2, Layers3, MousePointer2, Play, Plus, Save, Square, Trash2, Zap } from "lucide-react";
import { createGameObject, createScene, renderScene2D, serializeScene, VeloraRuntime, type GameObject2D, type Scene2D } from "../../../packages/game-engine/src";
import GameStudio3D from "./GameStudio3D";
import "./GameStudio.css";

type Props = { onOpenCreate: (prompt: string) => void };

export default function GameStudio({ onOpenCreate }: Props) {
  const [scene, setScene] = useState<Scene2D>(() => createScene());
  const [selectedId, setSelectedId] = useState<string | null>(() => null);
  const [playing, setPlaying] = useState(false);
  const [editorMode, setEditorMode] = useState<"2D" | "3D">("2D");
  const [panel, setPanel] = useState<"inspector" | "code">("inspector");
  const [script, setScript] = useState("// Velora Script — TypeScript-like game logic\nfunction onUpdate(delta: number) {\n  // Add gameplay behavior here.\n}\n");
  const [notice, setNotice] = useState("Scene ready");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragOffset = useRef({ x: 0, y: 0 });
  const selected = useMemo(() => scene.objects.find((object) => object.id === selectedId) ?? null, [scene, selectedId]);

  function draw(target = scene, selectedObject = selectedId) {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const bounds = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    renderScene2D(context, target, width, height, { selectedId: selectedObject, grid: true });
  }

  useEffect(() => { draw(); }, [scene, selectedId, editorMode]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [editorMode]);

  useEffect(() => {
    if (!playing) return;
    const runtime = new VeloraRuntime(scene, () => draw(scene, selectedId));
    runtime.start();
    setNotice("Preview running · press Space to test input");
    return () => runtime.stop();
  }, [playing]);

  function updateSelected(update: (object: GameObject2D) => GameObject2D) {
    if (!selectedId || playing) return;
    setScene((current) => ({ ...current, objects: current.objects.map((object) => object.id === selectedId ? update(object) : object) }));
  }

  function addObject() {
    const object = createGameObject("Sprite " + (scene.objects.length + 1), 0, 0);
    setScene((current) => ({ ...current, objects: [...current.objects, object] }));
    setSelectedId(object.id);
    setNotice("New object added");
  }

  function duplicateObject() {
    if (!selected) return;
    const copy = structuredClone(selected);
    copy.id = createGameObject().id;
    copy.name = selected.name + " Copy";
    copy.transform.position.x += 28;
    copy.transform.position.y -= 28;
    setScene((current) => ({ ...current, objects: [...current.objects, copy] }));
    setSelectedId(copy.id);
  }

  function deleteObject() {
    if (!selectedId) return;
    setScene((current) => ({ ...current, objects: current.objects.filter((object) => object.id !== selectedId) }));
    setSelectedId(null);
  }

  function pointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (playing) return;
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 800 - 400;
    const y = ((event.clientY - rect.top) / rect.height) * 500 - 250;
    const hit = [...scene.objects].reverse().find((object) => object.visible
      && Math.abs(object.transform.position.x - x) <= object.size.x * object.transform.scale.x / 2
      && Math.abs(object.transform.position.y - y) <= object.size.y * object.transform.scale.y / 2);
    setSelectedId(hit?.id ?? null);
    if (hit) {
      dragOffset.current = { x: hit.transform.position.x - x, y: hit.transform.position.y - y };
      canvas.setPointerCapture(event.pointerId);
    }
  }

  function pointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (playing || !selectedId || event.buttons !== 1) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 800 - 400 + dragOffset.current.x;
    const y = ((event.clientY - rect.top) / rect.height) * 500 - 250 + dragOffset.current.y;
    setScene((current) => ({ ...current, objects: current.objects.map((object) => object.id === selectedId
      ? { ...object, transform: { ...object.transform, position: { x: Math.round(x), y: Math.round(y) } } } : object) }));
  }

  function saveScene() {
    const blob = new Blob([serializeScene(scene)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "velora-scene.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Scene exported as JSON");
  }

  return (
    <section className="game-studio">
      <header className="game-studio-header">
        <div className="game-studio-brand"><span className="game-studio-mark"><Gamepad2 size={18} /></span><div><strong>VELORA Game Engine</strong><small>Native engine · 0.2.0</small></div></div>
        <div className="game-studio-actions">
          <span className="game-engine-status"><i /> {playing ? "PLAYING" : "EDITOR"}</span>
          <button className="game-tool-button" onClick={saveScene}><Save size={15} /> Export scene</button>
          <button className={playing ? "game-stop-button" : "game-play-button"} onClick={() => setPlaying((value) => !value)}>{playing ? <Square size={15} /> : <Play size={15} />}{playing ? "Stop" : "Play"}</button>
        </div>
      </header>
      <div className="game-studio-toolbar">
        <button className="game-tool-button active"><MousePointer2 size={15} /> Select</button>\n        <button className="game-tool-button" onClick={() => setEditorMode("3D")}><Box size={15} /> 3D Workspace</button>
        <button className="game-tool-button" onClick={addObject}><Plus size={15} /> Add object</button>
        <button className="game-tool-button" onClick={duplicateObject} disabled={!selected}><Copy size={15} /> Duplicate</button>
        <span className="game-toolbar-divider" />
        <span className="game-scene-label"><Layers3 size={14} /> {scene.name}</span>
        <span className="game-toolbar-spacer" />
        <button className="game-tool-button" onClick={() => { setPanel("code"); setNotice("Game scripting workspace opened"); }}><Code2 size={15} /> Game Code</button>
        <button className="game-tool-button" onClick={() => onOpenCreate("Actúa como asistente de desarrollo de videojuegos dentro de VELORA Game Engine. Ayúdame a continuar este proyecto. Escena actual (JSON):\n" + serializeScene(scene) + "\nScript de escena:\n" + script)}><Zap size={15} /> Open VELORA Create</button>
      </div>
      <div className="game-studio-workspace">
        <aside className="game-hierarchy">
          <div className="game-panel-heading"><span>SCENE HIERARCHY</span><button onClick={addObject} aria-label="Add object"><Plus size={15} /></button></div>
          <div className="game-hierarchy-list">
            {scene.objects.map((object) => <button key={object.id} className={selectedId === object.id ? "selected" : ""} onClick={() => setSelectedId(object.id)}>
              <Box size={14} /><span>{object.name}</span><small>{object.body.static ? "Static" : "Body"}</small>
            </button>)}
          </div>
          <div className="game-hierarchy-footer"><span>{scene.objects.length} objects</span><span>2D Scene</span></div>
        </aside>
        <main className="game-viewport">
          <div className="game-viewport-top"><span><span className="game-live-dot" /> SCENE VIEW</span><span>800 × 500 · 2D</span></div>
          <div className="game-canvas-wrap"><canvas ref={canvasRef} onPointerDown={pointerDown} onPointerMove={pointerMove} aria-label="Game scene editor viewport" /></div>
          <div className="game-viewport-bottom"><span>{selected ? selected.name : "No selection"}</span><span>{notice}</span><span>World coordinates</span></div>
        </main>
        <aside className="game-inspector">
          <div className="game-inspector-tabs"><button className={panel === "inspector" ? "active" : ""} onClick={() => setPanel("inspector")}>Inspector</button><button className={panel === "code" ? "active" : ""} onClick={() => setPanel("code")}>Game Code</button></div>
          {panel === "inspector" ? selected ? <div className="game-inspector-content">
            <div className="game-selected-object"><div className="game-object-icon"><Box size={18} /></div><div><strong>{selected.name}</strong><small>GameObject2D</small></div><button onClick={() => updateSelected((o) => ({ ...o, visible: !o.visible }))} aria-label="Toggle visibility">{selected.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button></div>
            <label className="game-field">Object name<input value={selected.name} onChange={(e) => updateSelected((o) => ({ ...o, name: e.target.value }))} /></label>
            <div className="game-inspector-section">TRANSFORM</div>
            <div className="game-field-grid"><label className="game-field">Position X<input type="number" value={Math.round(selected.transform.position.x)} onChange={(e) => updateSelected((o) => ({ ...o, transform: { ...o.transform, position: { ...o.transform.position, x: Number(e.target.value) } } }))} /></label><label className="game-field">Position Y<input type="number" value={Math.round(selected.transform.position.y)} onChange={(e) => updateSelected((o) => ({ ...o, transform: { ...o.transform, position: { ...o.transform.position, y: Number(e.target.value) } } }))} /></label></div>
            <div className="game-field-grid"><label className="game-field">Width<input type="number" min="1" value={selected.size.x} onChange={(e) => updateSelected((o) => ({ ...o, size: { ...o.size, x: Math.max(1, Number(e.target.value)) } }))} /></label><label className="game-field">Height<input type="number" min="1" value={selected.size.y} onChange={(e) => updateSelected((o) => ({ ...o, size: { ...o.size, y: Math.max(1, Number(e.target.value)) } }))} /></label></div>
            <label className="game-field">Tint<input type="color" value={selected.color} onChange={(e) => updateSelected((o) => ({ ...o, color: e.target.value }))} /></label>
            <div className="game-inspector-section">PHYSICS BODY</div>
            <label className="game-toggle"><input type="checkbox" checked={selected.body.enabled} onChange={(e) => updateSelected((o) => ({ ...o, body: { ...o.body, enabled: e.target.checked } }))} /> Enable body</label>
            <label className="game-toggle"><input type="checkbox" checked={selected.body.static} onChange={(e) => updateSelected((o) => ({ ...o, body: { ...o.body, static: e.target.checked } }))} /> Static body</label>
            <label className="game-field">Gravity scale<input type="number" step="0.1" value={selected.body.gravityScale} onChange={(e) => updateSelected((o) => ({ ...o, body: { ...o.body, gravityScale: Number(e.target.value) } }))} /></label>
            <button className="game-delete-button" onClick={deleteObject}><Trash2 size={14} /> Delete object</button>
          </div> : <div className="game-inspector-empty">Select an object in the scene to edit its properties.</div>
          : <div className="game-code-panel"><div className="game-code-intro"><Code2 size={16} /><span>Scene script</span></div><textarea spellCheck={false} value={script} onChange={(e) => setScript(e.target.value)} /><p>Scripts are editable in the studio. Runtime script execution and OpenCode tool access are the next integration layer.</p><button onClick={() => onOpenCreate("Continúa el desarrollo de este videojuego en VELORA Game Engine. Escena actual (JSON):\n" + serializeScene(scene) + "\nScript de escena:\n" + script)}><Zap size={14} /> Continue in VELORA Create</button></div>}
        </aside>
      </div>
      <footer className="game-studio-footer"><span><span className="game-live-dot" /> Engine ready</span><span>VELORA Engine · Custom runtime</span><span>Scene data stays in this workspace until exported</span></footer>
    </section>
  );
}
