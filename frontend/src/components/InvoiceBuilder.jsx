import { useState } from "react";
import toast from "react-hot-toast";
import api from "../lib/api";
import { formatCurrency } from "../lib/utils";
import { generateInvoicePDF } from "./InvoicePDF";

const GST_RATES = [0, 5, 12, 18, 28];

export default function InvoiceBuilder({ contacts, products, tenant, onCreated, onClose }) {
  const [contactId, setContactId] = useState("");
  const [supplyType, setSupplyType] = useState("intra");
  const [dueDate, setDueDate] = useState("");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [notes, setNotes] = useState("");
  const [discount, setDiscount] = useState(0);
  const [items, setItems] = useState([]);
  const [draftItem, setDraftItem] = useState({ product_id: "", description: "", hsn_code: "", qty: 1, unit_price: 0, gst_rate: 18 });

  function selectProduct(id) {
    const product = products.find((p) => p.id === id);
    if (product) {
      setDraftItem({
        product_id: product.id,
        description: product.name,
        hsn_code: product.hsn_code || "",
        qty: 1,
        unit_price: product.selling_price,
        gst_rate: product.gst_rate,
      });
    }
  }

  function addItem() {
    if (!draftItem.description) return;
    const amount = Number(draftItem.qty) * Number(draftItem.unit_price);
    setItems((prev) => [...prev, { ...draftItem, amount }]);
    setDraftItem({ product_id: "", description: "", hsn_code: "", qty: 1, unit_price: 0, gst_rate: 18 });
  }

  function removeItem(idx) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  const subtotal = items.reduce((s, i) => s + i.amount, 0);
  const taxableAmount = Math.max(subtotal - Number(discount || 0), 0);
  const avgGst = items.length ? items[0].gst_rate : 0;
  const gstTotal =
    supplyType === "intra" ? (taxableAmount * avgGst) / 100 : (taxableAmount * avgGst) / 100;
  const total = taxableAmount + gstTotal;

  async function handleSave(sendWhatsapp = false) {
    if (items.length === 0) {
      toast.error("Add at least one line item");
      return;
    }
    try {
      const res = await api.post("/invoices", {
        contact_id: contactId || null,
        due_date: dueDate || null,
        items,
        discount_amount: Number(discount || 0),
        payment_mode: paymentMode,
        notes,
        supply_type: supplyType,
      });
      toast.success(`Invoice ${res.data.invoice_number} created`);
      if (sendWhatsapp) {
        await api.post(`/invoices/${res.data.id}/send-whatsapp`);
        toast.success("Sent via WhatsApp");
      }
      onCreated?.(res.data);
      onClose?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to save invoice");
    }
  }

  function handlePreviewPdf() {
    const contact = contacts.find((c) => c.id === contactId);
    const doc = generateInvoicePDF({
      tenant,
      contact,
      invoice: {
        invoice_number: "DRAFT",
        invoice_date: new Date().toISOString(),
        due_date: dueDate,
        items,
        subtotal,
        discount_amount: discount,
        cgst_amount: supplyType === "intra" ? gstTotal / 2 : 0,
        sgst_amount: supplyType === "intra" ? gstTotal / 2 : 0,
        igst_amount: supplyType === "inter" ? gstTotal : 0,
        total_amount: total,
        payment_mode: paymentMode,
      },
    });
    doc.output("dataurlnewwindow");
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <select value={contactId} onChange={(e) => setContactId(e.target.value)} className="input">
          <option value="">Select contact...</option>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>{c.name} - {c.mobile}</option>
          ))}
        </select>
        <select value={supplyType} onChange={(e) => setSupplyType(e.target.value)} className="input">
          <option value="intra">Intra-state (CGST+SGST)</option>
          <option value="inter">Inter-state (IGST)</option>
        </select>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="input" />
        <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="input">
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="bank">Bank Transfer</option>
          <option value="credit">Credit</option>
        </select>
      </div>

      <div className="rounded-control border border-border p-3">
        <div className="grid grid-cols-6 gap-2">
          <select value={draftItem.product_id} onChange={(e) => selectProduct(e.target.value)} className="input col-span-2">
            <option value="">Select product...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <input type="number" value={draftItem.qty} onChange={(e) => setDraftItem((d) => ({ ...d, qty: e.target.value }))} placeholder="Qty" className="input" />
          <input type="number" step="0.01" value={draftItem.unit_price} onChange={(e) => setDraftItem((d) => ({ ...d, unit_price: e.target.value }))} placeholder="Rate" className="input" />
          <select value={draftItem.gst_rate} onChange={(e) => setDraftItem((d) => ({ ...d, gst_rate: Number(e.target.value) }))} className="input">
            {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
          </select>
          <button type="button" onClick={addItem} className="btn-secondary">Add Item</button>
        </div>

        {items.length > 0 && (
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-text-muted"><th>Item</th><th>Qty</th><th>Rate</th><th>GST</th><th>Amount</th><th /></tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx} className="border-t border-border">
                  <td className="py-1.5">{item.description}</td>
                  <td className="py-1.5">{item.qty}</td>
                  <td className="py-1.5">{formatCurrency(item.unit_price)}</td>
                  <td className="py-1.5">{item.gst_rate}%</td>
                  <td className="py-1.5">{formatCurrency(item.amount)}</td>
                  <td className="py-1.5 text-right">
                    <button type="button" onClick={() => removeItem(idx)} className="text-xs text-red-600">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="input" />

      <div className="ml-auto w-64 space-y-1 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
        <div className="flex justify-between items-center">
          <span>Discount</span>
          <input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} className="input w-24 py-1" />
        </div>
        {supplyType === "intra" ? (
          <>
            <div className="flex justify-between"><span>CGST</span><span>{formatCurrency(gstTotal / 2)}</span></div>
            <div className="flex justify-between"><span>SGST</span><span>{formatCurrency(gstTotal / 2)}</span></div>
          </>
        ) : (
          <div className="flex justify-between"><span>IGST</span><span>{formatCurrency(gstTotal)}</span></div>
        )}
        <div className="flex justify-between border-t border-border pt-1 font-bold"><span>TOTAL</span><span>{formatCurrency(total)}</span></div>
      </div>

      <div className="flex justify-end gap-2">
        <button onClick={() => handleSave(false)} className="btn-secondary">Save Draft</button>
        <button onClick={handlePreviewPdf} className="btn-secondary">Preview PDF</button>
        <button onClick={() => handleSave(true)} className="btn-primary">Save &amp; Send WhatsApp</button>
      </div>
    </div>
  );
}
