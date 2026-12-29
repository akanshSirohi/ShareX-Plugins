import '@fontsource-variable/plus-jakarta-sans/wght.css';
import './globals.css';

export const metadata = {
  title: 'ShareX Office',
  description: 'Create and edit documents, spreadsheets, presentations, and diagrams.'
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
