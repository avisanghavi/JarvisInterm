import React from "react";
export const Panel: React.FC<React.PropsWithChildren> = ({ children }) => (
  <div style={{ background: "#1a1a1a", color: "#fff", borderRadius: 12, padding: 12 }}>{children}</div>
); 