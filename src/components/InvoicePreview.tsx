import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CompanySettings, InvoiceData } from "@/types/invoice";
import { amountInWords, computeTotals, formatAmount, formatCurrency, formatDate, lineAmount } from "@/lib/invoiceMath";
import { CYCLE_LABELS } from "@/lib/renewals";

interface InvoicePreviewProps {
  data: InvoiceData;
  company: CompanySettings;
}

const Label = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500 ${className}`}>{children}</div>
);

/** UPI deep link that any UPI app can scan; includes the amount so the client pays the exact total. */
const upiLink = (upiId: string, payee: string, amount: number, note: string) => {
  // Keep "@" literal and spaces as %20: some UPI apps don't decode %40 or "+".
  const enc = (v: string) => encodeURIComponent(v).replace(/%40/g, "@");
  const params: [string, string][] = [["pa", upiId], ["pn", payee], ["cu", "INR"]];
  if (amount > 0) params.push(["am", amount.toFixed(2)]);
  if (note) params.push(["tn", note.slice(0, 50)]);
  return `upi://pay?${params.map(([k, v]) => `${k}=${enc(v)}`).join("&")}`;
};

const InvoicePreview = ({ data, company }: InvoicePreviewProps) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const [qr, setQr] = useState("");
  const totals = computeTotals(data);
  const isProforma = data.type === "proforma";
  const title = isProforma ? "Proforma Invoice" : data.taxMode === "none" ? "Invoice" : "Tax Invoice";
  const items = data.items.filter((i) => i.description || i.unitPrice > 0);
  const hasDiscount = items.some((i) => i.discountPct > 0);
  const hasHsn = items.some((i) => i.hsnSac);
  const halfRate = (data.taxRate || 0) / 2;
  const hasBank = company.bankAccountNumber || company.bankName;
  const stamp = data.status === "paid" ? "PAID" : data.status === "cancelled" ? "CANCELLED" : "";
  const gstin = company.gstin && !/^(nil|na|n\/a|-)$/i.test(company.gstin.trim()) ? company.gstin : "";

  const paymentTerm = data.dueDate
    ? `${isProforma ? "Valid until" : "Due by"} ${formatDate(data.dueDate)}`
    : isProforma
      ? "Payable in advance"
      : "Due on receipt";

  const showQr = !!company.upiId && totals.grandTotal > 0 && data.status !== "paid" && data.status !== "cancelled";
  useEffect(() => {
    if (!showQr) return setQr("");
    let alive = true;
    QRCode.toDataURL(upiLink(company.upiId, company.bankAccountName || company.name, totals.grandTotal, data.invoiceNumber), {
      margin: 0,
      width: 220,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(""));
    return () => {
      alive = false;
    };
  }, [showQr, company.upiId, company.bankAccountName, company.name, totals.grandTotal, data.invoiceNumber]);

  const details: [string, string][] = [
    ["Issue date", formatDate(data.date)],
    ...(data.dueDate ? [[isProforma ? "Valid until" : "Due date", formatDate(data.dueDate)] as [string, string]] : []),
    ["Place of supply", data.placeOfSupply || company.state || "—"],
    [
      "Tax",
      data.taxMode === "none"
        ? "Not applicable"
        : data.taxMode === "igst"
          ? `IGST ${data.taxRate}%`
          : `CGST ${halfRate}% + SGST ${halfRate}%`,
    ],
  ];

  return (
    <div className="invoice-sheet relative mx-auto flex min-h-[297mm] w-full max-w-[210mm] flex-col bg-white text-slate-800 shadow-xl ring-1 ring-slate-200 print:shadow-none print:ring-0">
      <div className="h-1.5 shrink-0 bg-brand-gradient" />

      {stamp && (
        <div
          className={`pointer-events-none absolute right-12 top-44 rotate-[-14deg] rounded-md border-4 px-4 py-1 text-3xl font-extrabold tracking-widest opacity-25 ${
            stamp === "PAID" ? "border-emerald-600 text-emerald-600" : "border-red-600 text-red-600"
          }`}
        >
          {stamp}
        </div>
      )}

      <div className="flex flex-1 flex-col px-10 pb-6 pt-7 print:px-[13mm] print:pb-[5mm] print:pt-[7mm]">
        {/* Header */}
        <header className="flex items-start justify-between gap-6 border-b border-slate-200 pb-3.5">
          <div className="flex items-start gap-3.5">
            {company.logoUrl && !logoFailed ? (
              <img
                src={company.logoUrl}
                alt=""
                className="h-14 w-14 shrink-0 rounded-md object-contain"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-brand-gradient text-xl font-bold text-white">
                {company.name.slice(0, 1)}
              </div>
            )}
            <div>
              <h1 className="text-[19px] font-bold leading-tight text-slate-900">{company.name}</h1>
              {company.tagline && <p className="text-[11px] font-medium text-indigo-600">{company.tagline}</p>}
              <p className="mt-1.5 whitespace-pre-line text-[10.5px] leading-[1.55] text-slate-600">{company.address}</p>
              <p className="text-[10.5px] leading-[1.55] text-slate-600">
                {[company.phone, company.email, company.website].filter(Boolean).join("  ·  ")}
              </p>
              {(gstin || company.pan) && (
                <p className="text-[10.5px] font-medium leading-[1.55] text-slate-700">
                  {gstin && <>GSTIN: {gstin}</>}
                  {gstin && company.pan && "  ·  "}
                  {company.pan && <>PAN: {company.pan}</>}
                </p>
              )}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <h2 className="text-[22px] font-extrabold uppercase leading-tight tracking-wide text-[#4f46e5]">{title}</h2>
            <p className="mt-1 font-mono text-[13px] font-semibold text-slate-800">
              {data.invoiceNumber ? `# ${data.invoiceNumber}` : "Number assigned on save"}
            </p>
            {!isProforma && data.taxMode !== "none" && (
              <p className="mt-0.5 text-[9.5px] uppercase tracking-wider text-slate-400">Original for recipient</p>
            )}
          </div>
        </header>

        {/* Bill to + document details */}
        <section className="mt-4 grid grid-cols-[1.25fr_1fr] gap-5">
          <div>
            <Label>Bill to</Label>
            <p className="mt-1.5 text-[15px] font-bold leading-snug text-slate-900">{data.clientName || "Client name"}</p>
            {data.clientCompany && <p className="text-[12.5px] font-medium text-slate-700">{data.clientCompany}</p>}
            {data.clientAddress && (
              <p className="mt-1 whitespace-pre-line text-[11px] leading-[1.55] text-slate-600">{data.clientAddress}</p>
            )}
            <p className="mt-1 text-[11px] leading-[1.55] text-slate-600">
              {[data.clientEmail, data.clientPhone].filter(Boolean).join("  ·  ")}
            </p>
            {data.clientGstin && <p className="text-[11px] font-medium leading-[1.55] text-slate-700">GSTIN: {data.clientGstin}</p>}
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="bg-slate-50 px-4 py-3">
              <Label>Amount {isProforma ? "payable" : data.status === "paid" ? "paid" : "due"}</Label>
              <p className="mt-0.5 text-[22px] font-extrabold leading-tight tabular text-slate-900">
                {formatCurrency(totals.grandTotal)}
              </p>
              <p className="text-[11px] font-medium text-indigo-600">{paymentTerm}</p>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-slate-200 px-4 py-2.5 text-[11px]">
              {details.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="text-right font-semibold text-slate-800">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Items */}
        <section className="mt-5">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="border-y-2 border-slate-900 text-left text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-600">
                <th className="w-8 py-2 pl-1">#</th>
                <th className="py-2 pr-3">Description</th>
                {hasHsn && <th className="w-[4.5rem] py-2 pr-2">HSN/SAC</th>}
                <th className="w-12 py-2 pr-2 text-right">Qty</th>
                <th className="w-[5.5rem] py-2 pr-2 text-right">Rate</th>
                {hasDiscount && <th className="w-14 py-2 pr-2 text-right">Disc.</th>}
                <th className="w-[6.5rem] py-2 pr-1 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-slate-400">
                    Add line items to see them here
                  </td>
                </tr>
              ) : (
                items.map((item, index) => (
                  <tr key={index} className="border-b border-slate-200 align-top">
                    <td className="py-[7px] pl-1 tabular text-slate-400">{String(index + 1).padStart(2, "0")}</td>
                    <td className="py-[7px] pr-3">
                      <div className="whitespace-pre-line font-medium leading-snug text-slate-900">{item.description}</div>
                      {item.renewalCycle && item.nextRenewalDate && (
                        <div className="mt-1 text-[10px] font-medium text-indigo-600">
                          ↻ Renews {CYCLE_LABELS[item.renewalCycle].toLowerCase()} · next on {formatDate(item.nextRenewalDate)}
                        </div>
                      )}
                    </td>
                    {hasHsn && <td className="py-[7px] pr-2 font-mono text-[11px] text-slate-600">{item.hsnSac}</td>}
                    <td className="py-[7px] pr-2 text-right tabular text-slate-700">{item.quantity}</td>
                    <td className="py-[7px] pr-2 text-right tabular text-slate-700">{formatAmount(item.unitPrice)}</td>
                    {hasDiscount && (
                      <td className="py-[7px] pr-2 text-right tabular text-slate-600">
                        {item.discountPct ? `${item.discountPct}%` : "—"}
                      </td>
                    )}
                    <td className="py-[7px] pr-1 text-right font-semibold tabular text-slate-900">
                      {formatAmount(lineAmount(item))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Amount in words + totals */}
        <section className="mt-3.5 grid grid-cols-[1fr_16.5rem] items-start gap-8 break-inside-avoid">
          <div className="pt-1">
            <Label>Amount in words</Label>
            <p className="mt-1 text-[12px] font-medium italic leading-snug text-slate-800">{amountInWords(totals.grandTotal)}</p>
          </div>
          <div className="text-[12px]">
            <div className="space-y-1">
              <Row label="Subtotal" value={totals.subtotal} />
              {totals.discountTotal > 0 && <Row label="Discount" value={-totals.discountTotal} />}
              {totals.discountTotal > 0 && data.taxMode !== "none" && <Row label="Taxable value" value={totals.taxable} />}
              {data.taxMode === "cgst_sgst" && (
                <>
                  <Row label={`CGST @ ${halfRate}%`} value={totals.halfTax} />
                  <Row label={`SGST @ ${halfRate}%`} value={totals.taxTotal - totals.halfTax} />
                </>
              )}
              {data.taxMode === "igst" && <Row label={`IGST @ ${data.taxRate}%`} value={totals.taxTotal} />}
            </div>
            <div className="mt-2 flex items-center justify-between rounded-md bg-brand-gradient px-3 py-2 text-white">
              <span className="text-[12px] font-semibold">Total (INR)</span>
              <span className="text-[16px] font-extrabold tabular">{formatCurrency(totals.grandTotal)}</span>
            </div>
          </div>
        </section>

        {/* Payment + signature */}
        <section className="mt-4 grid grid-cols-[1fr_auto] items-end gap-8 rounded-lg border border-slate-200 px-4 py-3 break-inside-avoid">
          <div className="flex gap-5">
            {qr && (
              <div className="shrink-0 text-center">
                <img src={qr} alt="UPI QR code" className="h-[22mm] w-[22mm]" />
                <p className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-slate-500">Scan to pay</p>
              </div>
            )}
            {hasBank || company.upiId ? (
              <div className="min-w-0">
                <Label>Payment details</Label>
                <dl className="mt-1.5 grid grid-cols-[5.75rem_1fr] gap-y-0.5 text-[11px]">
                  {company.bankAccountName && <Detail k="Account name" v={company.bankAccountName} />}
                  {company.bankName && <Detail k="Bank" v={company.bankName} />}
                  {company.bankAccountNumber && <Detail k="Account no." v={company.bankAccountNumber} mono />}
                  {company.bankIfsc && <Detail k="IFSC" v={company.bankIfsc} mono />}
                  {company.bankBranch && <Detail k="Branch" v={company.bankBranch} />}
                  {company.upiId && <Detail k="UPI ID" v={company.upiId} mono />}
                </dl>
              </div>
            ) : (
              <p className="text-xs text-slate-400 print:hidden">Add bank / UPI details in Settings to show them here.</p>
            )}
          </div>
          <div className="w-52 text-center">
            <p className="text-[11px] text-slate-600">For {company.name}</p>
            {/* Room to sign by hand, or the saved stamp + signature images */}
            <div className="relative h-[16mm]">
              {company.stampUrl && (
                <img
                  src={company.stampUrl}
                  alt=""
                  className="absolute left-1 top-[55%] h-[19mm] w-[19mm] -translate-y-1/2 object-contain opacity-90 mix-blend-multiply"
                />
              )}
              {company.signatureUrl && (
                <img
                  src={company.signatureUrl}
                  alt=""
                  className={`absolute bottom-0.5 h-[13mm] max-w-[40mm] object-contain object-bottom ${
                    company.stampUrl ? "right-1" : "inset-x-0 mx-auto"
                  }`}
                />
              )}
            </div>
            <div className="border-t border-slate-400 pt-1 text-[11px] font-semibold text-slate-800">
              {company.signatoryName || "Authorised Signatory"}
            </div>
          </div>
        </section>

        {(data.terms || data.notes) && (
          <section className="mt-3.5 grid grid-cols-2 gap-8 break-inside-avoid">
            {data.terms && (
              <div className={data.notes ? "" : "col-span-2"}>
                <Label>Terms &amp; conditions</Label>
                <p className="mt-1 whitespace-pre-line text-[10.5px] leading-[1.55] text-slate-600">{data.terms}</p>
              </div>
            )}
            {data.notes && (
              <div className={data.terms ? "" : "col-span-2"}>
                <Label>Notes</Label>
                <p className="mt-1 whitespace-pre-line text-[10.5px] leading-[1.55] text-slate-600">{data.notes}</p>
              </div>
            )}
          </section>
        )}

        {/* Footer sits at the bottom of the page */}
        <footer className="mt-auto pt-3 text-center text-[9.5px] leading-relaxed text-slate-500">
          <div className="border-t border-slate-200 pt-2">
            <p className="text-[10.5px] font-semibold text-slate-700">Thank you for your business!</p>
            <p>
              {isProforma
                ? "This is a proforma invoice issued for quotation / advance payment and is not a tax invoice."
                : "This is a computer-generated invoice."}
            </p>
          </div>
        </footer>
      </div>

      <div className="h-1.5 shrink-0 bg-brand-gradient" />
    </div>
  );
};

const Row = ({ label, value }: { label: string; value: number }) => (
  <div className="flex items-center justify-between px-1">
    <span className="text-slate-600">{label}</span>
    <span className="font-medium tabular text-slate-900">
      {value < 0 ? `− ${formatAmount(-value)}` : formatAmount(value)}
    </span>
  </div>
);

const Detail = ({ k, v, mono }: { k: string; v: string; mono?: boolean }) => (
  <>
    <dt className="text-slate-500">{k}</dt>
    <dd className={`font-medium text-slate-800 ${mono ? "font-mono text-[10.5px]" : ""}`}>{v}</dd>
  </>
);

export default InvoicePreview;
