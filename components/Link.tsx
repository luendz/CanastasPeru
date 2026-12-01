import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * <Link> de Next.js sin prefetch automático. Por defecto Next.js pide por
 * adelantado cada página enlazada que aparece en pantalla: una portada con
 * 20 enlaces hacía 20 renders extra en el Worker de Cloudflare, y al navegar
 * rápido eso superaba el límite de CPU del plan gratuito (error 1102).
 * Para volver a activarlo en un enlace concreto: <Link prefetch={true} …>.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
