import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Eraser, ImageUp, PenLine, Trash2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { exportDrawing, processUpload } from "@/lib/imageTools";

const INKS = [
  { name: "Blue", value: "#1e3a8a" },
  { name: "Black", value: "#111827" },
];

/** Shows the saved image on a checkerboard (so transparency is visible) with a remove button. */
const Current = ({ src, alt, onClear, tall }: { src: string; alt: string; onClear: () => void; tall?: boolean }) => (
  <div className="flex items-center gap-3 rounded-lg border bg-white p-3">
    <div
      className={`flex flex-1 items-center justify-center rounded-md ${tall ? "h-28" : "h-20"}`}
      style={{
        backgroundImage:
          "linear-gradient(45deg,#f1f5f9 25%,transparent 25%),linear-gradient(-45deg,#f1f5f9 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#f1f5f9 75%),linear-gradient(-45deg,transparent 75%,#f1f5f9 75%)",
        backgroundSize: "16px 16px",
        backgroundPosition: "0 0,0 8px,8px -8px,-8px 0",
      }}
    >
      <img src={src} alt={alt} className="max-h-full max-w-full object-contain" />
    </div>
    <Button type="button" variant="outline" size="sm" onClick={onClear}>
      <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
    </Button>
  </div>
);

const UploadBox = ({
  label,
  hint,
  maxW,
  maxH,
  onDone,
}: {
  label: string;
  hint: string;
  maxW: number;
  maxH: number;
  onDone: (dataUrl: string) => void;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handle = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      onDone(await processUpload(file, { removeBackground: removeBg, maxW, maxH }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handle(e.dataTransfer.files?.[0]);
        }}
        className={`flex h-32 w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed text-sm transition-colors ${
          dragOver ? "border-primary bg-primary/5" : "border-slate-200 hover:border-primary/60 hover:bg-slate-50"
        }`}
      >
        <ImageUp className="h-6 w-6 text-muted-foreground" />
        <span className="font-medium">{busy ? "Processing…" : label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handle(e.target.files?.[0])}
      />
      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
        <Checkbox checked={removeBg} onCheckedChange={(v) => setRemoveBg(v === true)} />
        Remove white paper background
      </label>
    </div>
  );
};

/** Signature pad: draw with mouse, finger or stylus. */
const DrawPad = ({ onDone }: { onDone: (dataUrl: string) => void }) => {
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
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(ratio, ratio);
      setEmpty(true);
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
    clear();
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
          className="h-40 w-full cursor-crosshair touch-none rounded-lg border-2 border-dashed border-slate-200 bg-white"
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
          <Button type="button" size="sm" onClick={use} disabled={empty}>
            <Check className="mr-1.5 h-3.5 w-3.5" /> Use signature
          </Button>
        </div>
      </div>
    </div>
  );
};

/** Settings block: signature (draw or upload) and company stamp (upload). */
const SignatureFields = ({
  signatureUrl,
  stampUrl,
  onChange,
}: {
  signatureUrl: string;
  stampUrl: string;
  onChange: (field: "signatureUrl" | "stampUrl", value: string) => void;
}) => (
  <>
    <div className="space-y-2">
      <Label className="text-xs">Signature</Label>
      {signatureUrl ? (
        <Current src={signatureUrl} alt="Signature" onClear={() => onChange("signatureUrl", "")} />
      ) : (
        <Tabs defaultValue="draw">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="draw">
              <PenLine className="mr-1.5 h-3.5 w-3.5" /> Draw
            </TabsTrigger>
            <TabsTrigger value="upload">
              <ImageUp className="mr-1.5 h-3.5 w-3.5" /> Upload
            </TabsTrigger>
          </TabsList>
          <TabsContent value="draw">
            <DrawPad onDone={(url) => onChange("signatureUrl", url)} />
          </TabsContent>
          <TabsContent value="upload">
            <UploadBox
              label="Upload a photo of your signature"
              hint="Sign on white paper · click or drop an image"
              maxW={600}
              maxH={240}
              onDone={(url) => onChange("signatureUrl", url)}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>

    <div className="space-y-2">
      <Label className="text-xs">Company stamp / seal</Label>
      {stampUrl ? (
        <Current src={stampUrl} alt="Company stamp" onClear={() => onChange("stampUrl", "")} tall />
      ) : (
        <div>
          <UploadBox
            label="Upload your company stamp"
            hint="Stamp on white paper · click or drop an image"
            maxW={400}
            maxH={400}
            onDone={(url) => onChange("stampUrl", url)}
          />
        </div>
      )}
    </div>
  </>
);

export default SignatureFields;
