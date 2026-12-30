import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import SignaturePad from "@/components/SignaturePad";
import { api } from "@/lib/api";

/**
 * Opened on a phone from the QR code in Settings. No login: the one-time token in the link is the permission.
 * Lives outside the login screen and the router (see App.tsx).
 */
const PhoneSign = ({ token }: { token: string }) => {
  const [state, setState] = useState<"checking" | "ready" | "sending" | "done" | "invalid">("checking");
  const [message, setMessage] = useState("");
  const [company, setCompany] = useState("");

  useEffect(() => {
    api
      .publicSignInfo(token)
      .then((r) => {
        setCompany(r.companyName);
        setState("ready");
      })
      .catch((e) => {
        setMessage((e as Error).message);
        setState("invalid");
      });
  }, [token]);

  const send = async (dataUrl: string) => {
    setState("sending");
    try {
      await api.publicSubmitSignature(token, dataUrl);
      setState("done");
    } catch (e) {
      setMessage((e as Error).message);
      setState("invalid");
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <div className="h-1 bg-brand-gradient" />
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-gradient font-bold text-white">
            {(company || "C").slice(0, 1)}
          </div>
          <div className="leading-tight">
            <div className="font-bold">{company || "Chang IT Solutions"}</div>
            <div className="text-xs text-muted-foreground">Invoice signature</div>
          </div>
        </div>

        {state === "checking" && (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {(state === "ready" || state === "sending") && (
          <>
            <h1 className="text-xl font-bold">Sign below</h1>
            <p className="mb-4 text-sm text-muted-foreground">
              Use your finger. Turn your phone sideways for more room. This signature will be printed on your invoices.
            </p>
            <SignaturePad
              className="h-[45dvh] min-h-56"
              submitLabel={state === "sending" ? "Sending…" : "Send"}
              busy={state === "sending"}
              onDone={send}
            />
          </>
        )}

        {state === "done" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <CheckCircle2 className="h-14 w-14 text-emerald-500" />
            <h1 className="text-xl font-bold">Signature sent</h1>
            <p className="text-sm text-muted-foreground">
              It's now on your computer screen. Click <span className="font-medium text-foreground">Save settings</span>{" "}
              there to keep it. You can close this page.
            </p>
          </div>
        )}

        {state === "invalid" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <XCircle className="h-14 w-14 text-red-500" />
            <h1 className="text-xl font-bold">Link not valid</h1>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default PhoneSign;
