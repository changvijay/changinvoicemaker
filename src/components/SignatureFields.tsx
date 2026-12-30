import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImageUp, PenLine, Smartphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { processUpload } from "@/lib/imageTools";
import SignaturePad from "@/components/SignaturePad";
import PhoneSignPanel from "@/components/PhoneSignPanel";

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
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="draw">
              <PenLine className="mr-1.5 h-3.5 w-3.5" /> Draw
            </TabsTrigger>
            <TabsTrigger value="phone">
              <Smartphone className="mr-1.5 h-3.5 w-3.5" /> Phone
            </TabsTrigger>
            <TabsTrigger value="upload">
              <ImageUp className="mr-1.5 h-3.5 w-3.5" /> Upload
            </TabsTrigger>
          </TabsList>
          <TabsContent value="draw">
            <SignaturePad onDone={(url) => onChange("signatureUrl", url)} />
          </TabsContent>
          <TabsContent value="phone">
            <PhoneSignPanel onSigned={(url) => onChange("signatureUrl", url)} />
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
