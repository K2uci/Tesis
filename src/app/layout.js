import '@/estilos/global.css';

export const metadata = {
  title: 'La Markesina — Gestión de pedidos y ventas',
  description: 'Portal web para la gestión de pedidos y ventas de la MIPYME mayorista La Markesina',
};

export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
