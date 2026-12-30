import { AppleLogo, LinuxLogo, WindowsLogo } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { BASE } from "@/components/site/app-link";
import { PageHero, SITE_VIEWPORT, SitePage } from "@/components/site/chrome";
import { PrimaryDownload } from "@/components/site/os-download";
import { QUESTIONS, Questions } from "@/components/site/questions";
import { getLatestRelease, REPO, type Build } from "@/lib/releases";
import { pageMeta } from "@/lib/site";

export const viewport = SITE_VIEWPORT;
export const metadata = pageMeta("/download", "Download Stjarna for Windows, Mac and Linux, free", "Get Stjarna for Windows, macOS or Linux, and the Chrome extension. Free, open source, no account needed.");

const GROUPS: { platform: Build["platform"]; name: string; icon: typeof WindowsLogo; pick: string; note: string }[] = [
  {
    platform: "windows",
    name: "Windows",
    icon: WindowsLogo,
    pick: "Most PCs need x64. Laptops with a Snapdragon chip need ARM64.",
    note: "Windows may say it protected your PC, because the installer isn't signed yet. Click More info, then Run anyway.",
  },
  {
    platform: "mac",
    name: "Mac",
    icon: AppleLogo,
    pick: "Macs with an M chip need Apple silicon. Older ones need Intel.",
    note: "Drag Stjarna into Applications and open it. If macOS stops it, open System Settings, then Privacy & Security, and click Open Anyway.",
  },
  {
    platform: "linux",
    name: "Linux",
    icon: LinuxLogo,
    pick: "AppImage runs almost anywhere. Use .deb on Ubuntu and Debian, .rpm on Fedora and openSUSE.",
    note: "ARM64 builds run on Raspberry Pi, and on Chromebooks with Linux turned on.",
  },
];

// The one most people need comes first.
const COMMON = ["x64.exe", "arm64.dmg", "x64.AppImage", "x64.deb", "x64.rpm"];
const rank = (b: Build) => (COMMON.findIndex((c) => c === b.arch + b.name.slice(b.name.lastIndexOf("."))) + COMMON.length + 1) % (COMMON.length + 1);

const archLabel = (a: Build["arch"], platform: Build["platform"]) =>
  a === "universal" ? "Apple silicon and Intel" : platform === "mac" ? (a === "arm64" ? "Apple silicon" : "Intel") : a === "arm64" ? "ARM64" : "x64";

const STEPS = [
  ["Download it and unzip it.", "Right-click the file, then Extract all."],
  ["Open chrome://extensions.", "Type it in the address bar. Turn on Developer mode, top right."],
  ["Click Load unpacked.", "Pick the stjarna-chrome-extension folder, the one with manifest.json in it."],
  ["Click the Stjarna icon on a page.", "Turn on Use the tab I'm on, then ask in the app."],
];

export default async function DownloadPage() {
  const release = await getLatestRelease();
  return (
    <SitePage>
      <PageHero title="Get Stjarna" body="Free for Windows, Mac and Linux. No account, no card.">
        <PrimaryDownload release={release} className="btn-primary px-7 py-3.5 text-lg" />
        {release && (
          <p className="text-[var(--faint)]">
            Version {release.version},{" "}
            <a href={release.notesUrl} className="link">
              what&apos;s new
            </a>
          </p>
        )}
      </PageHero>

      <section aria-labelledby="desktop" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-20 sm:px-6">
        <h2 id="desktop" className="text-[clamp(2.1rem,4.6vw,3.25rem)] leading-[1.05]">
          Every download
        </h2>
        {release?.builds.length ? (
          <div className="mt-10 grid gap-x-10 gap-y-14 md:grid-cols-3">
            {GROUPS.map(({ platform, name, icon: Icon, pick, note }) => (
              <div key={platform}>
                <h3 className="flex items-center gap-2.5 text-2xl">
                  <Icon className="size-7 text-[var(--tide)]" weight="fill" aria-hidden />
                  {name}
                </h3>
                <p className="mt-2 text-[var(--mist)] md:min-h-[4.5rem]">{pick}</p>
                <ul className="mt-4 border-t border-[var(--line)]">
                  {release.builds
                    .filter((b) => b.platform === platform)
                    .sort((a, b) => rank(a) - rank(b))
                    .map((b) => (
                      <li key={b.name} className="border-b border-[var(--line)]">
                        <a href={b.url} className="flex justify-between gap-3 py-3 hover:text-[var(--tide)]">
                          <span className="font-medium">
                            {archLabel(b.arch, b.platform)} <span className="font-normal text-[var(--mist)]">{b.name.slice(b.name.lastIndexOf("."))}</span>
                          </span>
                          <span className="whitespace-nowrap text-[var(--mist)]">{(b.size / 1e6).toFixed(0)} MB</span>
                        </a>
                      </li>
                    ))}
                </ul>
                <p className="mt-4 text-[15px] text-[var(--mist)]">{note}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-lg text-[var(--mist)]">
            The list couldn&apos;t be loaded just now.{" "}
            <a href={`https://github.com/${REPO}/releases/latest`} className="link">
              See the downloads on GitHub
            </a>
          </p>
        )}
      </section>

      <section aria-labelledby="chrome" className="mx-auto grid max-w-6xl scroll-mt-20 gap-x-16 gap-y-10 px-4 pt-28 sm:px-6 lg:grid-cols-2">
        <div>
          <h2 id="chrome" className="text-[clamp(2.1rem,4.6vw,3.25rem)] leading-[1.05]">
            Chrome extension
          </h2>
          <p className="mt-4 max-w-[46ch] text-lg text-[var(--mist)]">
            Lets the AI in the app read and use the browser tabs you share with it. Buying, sending and deleting always wait for your OK. Works in Chrome and Edge.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href={`${BASE}/downloads/stjarna-chrome-extension.zip`} download className="btn-plain px-6 py-3">
              Download the extension
            </a>
            <Link href="/features#chrome" className="link">
              What it does
            </Link>
          </div>
        </div>
        <ol className="border-t border-[var(--line)]">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[2rem_1fr] gap-3 border-b border-[var(--line)] py-5">
              <span className="text-xl font-semibold text-[#7480a6]">{i + 1}</span>
              <div>
                <h3 className="text-lg">{t}</h3>
                <p className="mt-0.5 text-[var(--mist)]">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <Questions items={QUESTIONS.install} />
    </SitePage>
  );
}
