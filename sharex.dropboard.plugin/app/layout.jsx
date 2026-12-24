import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata = {
  title: "Dropboard · ShareX",
  description: "Send links, text, and code to another device with ShareX.",
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
