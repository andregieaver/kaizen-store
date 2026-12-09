import { LogoPicture } from "@/components/logo-picture";
import { getPlatformLogoDark } from "@/server/platform-navigation";

import { FOCUS_HEADLINE } from "./focus-ink";

/**
 * Kaizena Flow's logo in the sign-in frame's top bar (D948): the logo for dark backgrounds from Platform → Navigation (D60), as the site's
 * header draws it on ink, at the height of the platform's footer logo. Without one, the name in the site's headline face: the light
 * logo would be dark on the frame's ink. A server part of the frame, which only server code imports (the pages before signing in).
 */
export async function FocusBrand() {
  const logo = await getPlatformLogoDark();
  if (!logo) {
    return (
      <span style={FOCUS_HEADLINE} className="text-title tracking-tight">
        Kaizena Flow
      </span>
    );
  }
  return (
    <LogoPicture
      logo={logo}
      logoDark={null}
      darkBehind={{ light: true, dark: true }}
      alt="Kaizena Flow"
      priority
      className="h-8 max-w-44 md:max-w-56 w-auto min-w-0 object-contain object-left"
    />
  );
}
