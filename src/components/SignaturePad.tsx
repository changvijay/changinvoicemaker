import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportDrawing } from "@/lib/imageTools";

const INKS = [
  { name: "Blue", value: "#1e3a8a" },
  { name: "Black", value: "#111827" },
];

/** Signature pad: draw with mouse, finger or stylus. */
const SignaturePad = ({
  onDone,
  className = "h-40",
  submitLabel = "Use signature",
  busy = false,
}: {
  onDone: (dataUrl: string) => void;
  /** Height of the drawing area (Tailwind classes). */
  className?: string;
  submitLabel?: string;
  busy?: boolean;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const lastMid = useRef<{ x: number; y: number } | null>(null);
  const [ink, setInk] = useState(INKS[0].value);
  const [empty, setEmpty] = useState(true);

  // Size the canvas to its box at device resolution so strokes stay crisp.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      // Phones fire "resize" when the address bar slides in/out: skip if the size did not change,
      // and keep what was already drawn when it did (e.g. rotating the phone).
      if (w === canvas.width && h === canvas.height) return;
      const snapshot = document.createElement("canvas");
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      if (canvas.width && canvas.height) snapshot.getContext("2d")!.drawImage(canvas, 0, 0);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (snapshot.width && snapshot.height) ctx.drawImage(snapshot, 0, 0);
      ctx.scale(ratio, ratio);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const point = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, p: e.pressure || 0.5 };
  };

  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    const pt = point(e);
    last.current = pt;
    lastMid.current = pt;
    const ctx = canvasRef.current!.getContext("2d")!;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
    setEmpty(false);
  };

  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current || !lastMid.current) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    const pt = point(e);
    const mid = { x: (last.current.x + pt.x) / 2, y: (last.current.y + pt.y) / 2 };
    ctx.strokeStyle = ink;
    ctx.lineWidth = e.pointerType === "pen" ? 1.2 + pt.p * 2.2 : 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    // Smooth curve: from the previous midpoint to this midpoint, bending through the last point.
    ctx.moveTo(lastMid.current.x, lastMid.current.y);
    ctx.quadraticCurveTo(last.current.x, last.current.y, mid.x, mid.y);
    ctx.stroke();
    last.current = pt;
    lastMid.current = mid;
  };

  const up = () => {
    drawing.current = false;
    last.current = null;
    lastMid.current = null;
  };

  const clear = () => {
    const canvas = canvasRef.current!;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
  };

  const use = () => {
    const url = exportDrawing(canvasRef.current!);
    if (!url) return toast.error("Draw your signature first.");
    onDone(url);
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <canvas
          ref={canvasRef}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          className={`${className} w-full cursor-crosshair touch-none rounded-lg border-2 border-dashed border-slate-200 bg-white`}
        />
        <div className="pointer-events-none absolute inset-x-6 bottom-9 border-b border-slate-200" />
        {empty && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            Sign here with your mouse, finger or pen
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Ink</span>
        {INKS.map((c) => (
          <button
            key={c.value}
            type="button"
            title={c.name}
            onClick={() => setInk(c.value)}
            className={`h-5 w-5 rounded-full ring-offset-2 ${ink === c.value ? "ring-2 ring-primary" : ""}`}
            style={{ background: c.value }}
          />
        ))}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={clear} disabled={empty}>
            <Eraser className="mr-1.5 h-3.5 w-3.5" /> Clear
          </Button>
          <Button type="button" size="sm" onClick={use} disabled={empty || busy}>
            <Check className="mr-1.5 h-3.5 w-3.5" /> {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SignaturePad;
