import { T, css } from "../theme";
import Icon from "./Icon";

export default function UpsellPrompt({ message, onUpgrade }) {
  return (
    <div style={{
      background: T.card,
      border: `1px solid ${T.accent}44`,
      borderRadius: 16,
      padding: "24px 20px",
      marginBottom: 10,
      textAlign: "center"
    }}>
      <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}><Icon name="lock" size={28} color={T.accent} /></div>
      <div style={{ fontSize: 14, color: T.text, marginBottom: 8 }}>
        {message}
      </div>
      <button
        onClick={onUpgrade}
        style={{
          ...css.btn,
          marginTop: 12,
          width: "auto",
          padding: "10px 24px",
          fontSize: 13,
        }}
      >
        Upgrade to Premium →
      </button>
    </div>
  );
}
