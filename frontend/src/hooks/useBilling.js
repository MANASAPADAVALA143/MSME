import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";

export function useBilling(filters = {}) {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/invoices", { params: filters });
      setInvoices(res.data);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  async function createInvoice(payload) {
    const res = await api.post("/invoices", payload);
    setInvoices((prev) => [res.data, ...prev]);
    return res.data;
  }

  async function recordPayment(id, payload) {
    const res = await api.post(`/invoices/${id}/record-payment`, payload);
    setInvoices((prev) => prev.map((inv) => (inv.id === id ? res.data : inv)));
    return res.data;
  }

  async function sendWhatsapp(id) {
    return api.post(`/invoices/${id}/send-whatsapp`);
  }

  return { invoices, loading, refetch: fetchInvoices, createInvoice, recordPayment, sendWhatsapp };
}
