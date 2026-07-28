import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";

export function useInventory(filters = {}) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/products", { params: filters });
      setProducts(res.data);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  async function createProduct(payload) {
    const res = await api.post("/products", payload);
    setProducts((prev) => [res.data, ...prev]);
    return res.data;
  }

  async function updateProduct(id, payload) {
    const res = await api.put(`/products/${id}`, payload);
    setProducts((prev) => prev.map((p) => (p.id === id ? res.data : p)));
    return res.data;
  }

  async function deleteProduct(id) {
    await api.delete(`/products/${id}`);
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  return { products, loading, refetch: fetchProducts, createProduct, updateProduct, deleteProduct };
}
