/** Whether the button `event` pressed is still on screen: asked once the dialog it opens has downloaded. */
export function stillShown(event: MouseEvent): () => boolean {
  const button = event.currentTarget as HTMLElement;
  return () => button.checkVisibility({ visibilityProperty: true });
}
