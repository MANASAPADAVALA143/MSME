import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatCurrency, formatDate } from "../lib/utils";

export function generateInvoicePDF({ tenant, contact, invoice }) {
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.setFont(undefined, "bold");
  doc.text(tenant?.business_name || "Business Name", 14, 18);
  doc.setFontSize(9);
  doc.setFont(undefined, "normal");
  doc.text(`GSTIN: ${tenant?.gstin || "-"}`, 14, 24);
  doc.text(`${tenant?.address || ""} ${tenant?.city || ""} ${tenant?.state || ""}`, 14, 29);

  doc.setFontSize(14);
  doc.setFont(undefined, "bold");
  doc.text("TAX INVOICE", 150, 18);
  doc.setFontSize(9);
  doc.setFont(undefined, "normal");
  doc.text(`Invoice #: ${invoice.invoice_number}`, 150, 24);
  doc.text(`Date: ${formatDate(invoice.invoice_date)}`, 150, 29);
  doc.text(`Due: ${formatDate(invoice.due_date)}`, 150, 34);

  doc.setFont(undefined, "bold");
  doc.text("Bill To:", 14, 42);
  doc.setFont(undefined, "normal");
  doc.text(contact?.name || "-", 14, 47);
  doc.text(`GSTIN: ${contact?.gstin || "-"}`, 14, 52);
  doc.text(contact?.address || "", 14, 57);

  autoTable(doc, {
    startY: 64,
    head: [["#", "Description", "HSN", "Qty", "Unit", "Rate", "GST%", "Amount"]],
    body: invoice.items.map((item, idx) => [
      idx + 1,
      item.description,
      item.hsn_code || "-",
      item.qty,
      item.unit || "pcs",
      formatCurrency(item.unit_price),
      `${item.gst_rate}%`,
      formatCurrency(item.amount),
    ]),
    theme: "grid",
    headStyles: { fillColor: [15, 23, 42] },
  });

  const finalY = doc.lastAutoTable.finalY + 6;
  autoTable(doc, {
    startY: finalY,
    body: [
      ["Subtotal", formatCurrency(invoice.subtotal)],
      ["Discount", formatCurrency(invoice.discount_amount)],
      ...(invoice.igst_amount > 0
        ? [["IGST", formatCurrency(invoice.igst_amount)]]
        : [
            ["CGST", formatCurrency(invoice.cgst_amount)],
            ["SGST", formatCurrency(invoice.sgst_amount)],
          ]),
      ["TOTAL", formatCurrency(invoice.total_amount)],
    ],
    theme: "plain",
    styles: { fontSize: 10 },
    columnStyles: { 0: { fontStyle: "bold" }, 1: { halign: "right" } },
    margin: { left: 130 },
  });

  const footerY = doc.lastAutoTable.finalY + 12;
  doc.setFontSize(9);
  doc.text(`Payment Mode: ${invoice.payment_mode || "-"}`, 14, footerY);
  doc.text("Thank you for your business.", 14, footerY + 6);
  doc.setFontSize(8);
  doc.setTextColor(150);
  doc.text("Powered by Gnanova Biz | gnanova.pro", 14, footerY + 16);

  return doc;
}

export default function InvoicePDF({ tenant, contact, invoice, onGenerated }) {
  function handleDownload() {
    const doc = generateInvoicePDF({ tenant, contact, invoice });
    doc.save(`${invoice.invoice_number}.pdf`);
    onGenerated?.(doc);
  }

  return (
    <button onClick={handleDownload} className="btn-secondary">
      Download PDF
    </button>
  );
}
