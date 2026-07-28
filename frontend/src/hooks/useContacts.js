import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";

export function useContacts(filters = {}) {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/contacts", { params: filters });
      setContacts(res.data);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  async function createContact(payload) {
    const res = await api.post("/contacts", payload);
    setContacts((prev) => [res.data, ...prev]);
    return res.data;
  }

  async function updateContact(id, payload) {
    const res = await api.put(`/contacts/${id}`, payload);
    setContacts((prev) => prev.map((c) => (c.id === id ? res.data : c)));
    return res.data;
  }

  async function deleteContact(id) {
    await api.delete(`/contacts/${id}`);
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }

  return { contacts, loading, error, refetch: fetchContacts, createContact, updateContact, deleteContact };
}
