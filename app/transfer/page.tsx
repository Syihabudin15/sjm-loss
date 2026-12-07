"use client";

import { useState } from "react";

export default function TransferPage() {
  //   const [sourceAccount, setSourceAccount] = useState("888801000003301");
  const [beneficiaryAccount, setBeneficiaryAccount] =
    useState("888801000157508");
  //   const [amount, setAmount] = useState("50000");
  //   const [remark, setRemark] = useState("Tes transfer sandbox");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<any>(null);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResponse(null);

    try {
      const res = await fetch("/api/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account_no: beneficiaryAccount }),
      });
      const data = await res.json();
      setResponse(data);
    } catch (err) {
      console.log(err);
      setResponse({ error: "Gagal menghubungi API" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="max-w-md mx-auto p-6">
      <h1 className="text-xl font-bold mb-4">Cek Validitas Rekening</h1>
      <form onSubmit={handleTransfer} className="space-y-4">
        <div>
          <label className="block text-sm font-medium">
            Rekening Tujuan (Sandbox)
          </label>
          <input
            type="text"
            value={beneficiaryAccount}
            onChange={(e) => setBeneficiaryAccount(e.target.value)}
            className="w-full border p-2 rounded"
            required
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 text-white py-2 rounded font-medium disabled:opacity-50"
        >
          {loading ? "Memproses..." : "Cek Rekening"}
        </button>
      </form>

      {response && (
        <div className="mt-6 p-4 bg-gray-100 rounded text-xs overflow-x-auto">
          <pre>{JSON.stringify(response, null, 2)}</pre>
        </div>
      )}
    </main>
  );
}
