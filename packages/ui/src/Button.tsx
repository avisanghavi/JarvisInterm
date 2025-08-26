import React from "react";
export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = (p) => (
  <button {...p} style={{ padding: "6px 10px", borderRadius: 8 }}>{p.children}</button>
); 