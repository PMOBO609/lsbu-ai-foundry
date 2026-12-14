import { Link } from "react-router-dom";
import { Button } from "../components/ui.jsx";

export default function NotFound({ message = "That page doesn't exist." }) {
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <p className="text-6xl font-black text-navy-100">404</p>
      <h1 className="mt-2 text-xl font-bold text-navy-900">Page not available</h1>
      <p className="mt-1 text-slate-600">{message}</p>
      <Link to="/" className="mt-6"><Button variant="navy">Back to the dashboard</Button></Link>
    </div>
  );
}
