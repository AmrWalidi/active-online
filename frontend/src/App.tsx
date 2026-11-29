import { useState } from "react";
import LoginPage from "./pages/LoginPage/LoginPage";
import type { AuthUser, LoginResponse } from "./types/auth";

function App() {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const savedUser = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    if (!savedUser || !token) return null;

    try {
      return JSON.parse(savedUser) as AuthUser;
    } catch {
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      return null;
    }
  });

  function handleLogin(data: LoginResponse) {
    setUser(data.user);
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  }

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <div style={{ padding: 40 }}>
      <h1>Welcome, {user.name}</h1>
      <p>{user.role}</p>
      <p>{user.department ?? "No department"}</p>

      <button onClick={handleLogout}>Logout</button>
    </div>
  );
}

export default App;
