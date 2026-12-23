import { Mark } from "../../mark";

export default function Loading() {
  return (
    <div className="detail">
      <Mark name="skeleton" />
      <div className="bone" style={{ width: "60%", height: 30 }} />
      <div className="bone" style={{ width: "40%" }} />
      <div className="bone" style={{ marginTop: 20 }} />
      <div className="bone" />
      <div className="bone" />
    </div>
  );
}
