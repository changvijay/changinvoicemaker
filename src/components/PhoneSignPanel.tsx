import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Loader2, QrCode, RefreshCw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type State =
  | { step: "idle" }
  | { step: "loading" }
  | { step: "waiting"; qr: string; link: string; token: string; expiresAt: number }
  | { step: "expired" }
  | { step: "error"; message: string };

/** Shows a one-time QR code; the phone that scans it can draw the signature, which then appears here. */
const PhoneSignPanel = ({ onSigned }: { onSigned: (dataUrl: string) => void }) => {
  const [state, setState] = useState<State>({ step: "idle" });
  const [now, setNow] = useState(Date.now());
  const onSignedRef = useRef(onSigned);
  onSignedRef.current = onSigned;

  const start = useCallback(async () => {
    setState({ step: "loading" });
    try {
      const { token, expiresAt } = await api.createSignRequest();
      const link = `${window.location.origin}/sign/${token}`;
      const qr = await QRCode.toDataURL(link, { margin: 1, width: 360, errorCorrectionLevel: "M" });
      setState({ step: "waiting", qr, link, token, expiresAt: new Date(expiresAt).getTime() });
    } catch (e) {
      setState({ step: "error", message: (e as Error).message });
    }
  }, []);

  // While the QR is showing: tick the countdown and ask the server every 2 s whether the phone has signed.
  const token = state.step === "waiting" ? state.token : null;
  const expiresAt = state.step === "waiting" ? state.expiresAt : 0;
  useEffect(() => {
    if (!token) return;
    let stopped = false;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (stopped) return;
      try {
        const r = await api.signRequestStatus(token);
        if (stopped) return;
        if (r.status === "signed" && r.signatureUrl) {
          onSignedRef.current(r.signatureUrl);
          toast.success("Signature received from your phone. Click Save settings to keep it.");
          setState({ step: "idle" });
          return;
        }
        if (r.status !== "pending" || Date.now() > expiresAt) {
          setState({ step: "expired" });
          return;
        }
      } catch {
        // network hiccup: keep trying until the link expires
      }
      timer = setTimeout(poll, 2000);
    };
    timer = setTimeout(poll, 2000);
    return () => {
      stopped = true;
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, [token, expiresAt]);

  if (state.step === "waiting") {
    const left = Math.max(0, Math.round((state.expiresAt - now) / 1000));
    const isLocal = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(window.location.hostname);
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-slate-200 p-4 text-center sm:flex-row sm:text-left">
        <img src={state.qr} alt="QR code to sign with your phone" className="h-40 w-40 shrink-0 rounded-md border bg-white p-1" />
        <div className="space-y-2 text-sm">
          <p className="font-medium">Scan with your phone camera</p>
          <ol className="list-decimal space-y-0.5 pl-4 text-xs text-muted-foreground">
            <li>Open the link that appears</li>
            <li>Sign with your finger and tap <span className="font-medium text-foreground">Send</span></li>
            <li>It shows up here automatically</li>
          </ol>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Waiting for your phone · expires in {Math.floor(left / 60)}:
            {String(left % 60).padStart(2, "0")}
          </p>
          {isLocal && (
            <p className="text-xs text-amber-600">
              You are on a local address, which your phone can't open. Use the live site for this.
            </p>
          )}
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setState({ step: "idle" })}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-200 p-4 text-center">
      <Smartphone className="h-6 w-6 text-muted-foreground" />
      <p className="text-sm font-medium">
        {state.step === "expired" ? "That QR code expired" : "Sign on your phone"}
      </p>
      <p className="text-xs text-muted-foreground">
        {state.step === "error"
          ? state.message
          : "Show a QR code, scan it with your phone and sign with your finger."}
      </p>
      <Button type="button" size="sm" onClick={start} disabled={state.step === "loading"}>
        {state.step === "loading" ? (
          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
        ) : state.step === "expired" || state.step === "error" ? (
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
        ) : (
          <QrCode className="mr-1.5 h-3.5 w-3.5" />
        )}
        {state.step === "expired" || state.step === "error" ? "New QR code" : "Show QR code"}
      </Button>
    </div>
  );
};

export default PhoneSignPanel;
