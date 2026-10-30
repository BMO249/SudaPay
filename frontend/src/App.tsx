import { useEffect, useState } from "react";

type Health = { status: string; database: string };

export default function App() {
  const [data, setData] = useState<Health | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("http://127.0.0.1:8000/health")
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  return (
    <div style={{ padding: 32, fontFamily: "sans-serif" }}>
      <h1>SudaPay</h1>
      <p>React: running</p>
      <p>API: {data ? data.status : error || "loading..."}</p>
      <p>Database: {data ? data.database : error || "loading..."}</p>
    </div>
  );
}
