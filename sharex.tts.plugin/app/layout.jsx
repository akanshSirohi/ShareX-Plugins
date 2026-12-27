import './globals.css';
import plugin from '../config.json';

const base = process.env.NODE_ENV === 'development' ? '' : '/SharexApp/' + plugin.package.replaceAll('.', '-');

export const metadata = {
  title: 'Sharex: Text To Speech',
  description: 'Local speech generation with Kokoro and Supertonic 3.',
  icons: base + '/runtime/icon.svg',
};

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
