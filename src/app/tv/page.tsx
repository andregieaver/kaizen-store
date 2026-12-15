import { TvScreen } from "@/components/tv/tv-screen";

/**
 * The TV board (D1014) at `kaizenaflow.com/tv`: a TV that is not connected shows a code to type in the admin; once connected it shows that
 * store's day. A signed-in member opens a store's board here with `?store=` (the admin's Open the board here), without a code.
 */
export default function TvPage() {
  return <TvScreen />;
}
