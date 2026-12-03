import React from "react";

/** الويب: خريطة OpenStreetMap داخل iframe */
export function LeafletView({ html, title }: { html: string; title: string }) {
  return React.createElement("iframe", { srcDoc: html, title, style: { border: 0, width: "100%", height: "100%" } });
}
