import { useEffect, useState } from "react";

interface HealthResponse {
  success: boolean;
  message: string;
  timestamp: string;
}

function App() {
  const [status, setStatus] = useState("Connecting...");

  useEffect(() => {
    fetch("http://localhost:5000/api/health/db")
      .then((response) => {
        if (!response.ok) {
          throw new Error("API connection failed");
        }
        return response.json();
      })
      .then((data: HealthResponse) => {
        setStatus(data.message);
      })
      .catch(() => {
        setStatus("Backend connection failed");
      });
  }, []);

  return (
    <main style={{ padding: "40px", fontFamily: "Arial" }}>
      <h1>Active Online</h1>
      <p>Central Management System</p>
      <p>Backend status: {status}</p>
    </main>
  );
}

export default App;
