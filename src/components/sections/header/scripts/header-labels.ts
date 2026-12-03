export type MenuLabels = {
  readonly openMenu: string;
  readonly closeMenu: string;
};

export function readMenuLabels(toggle: HTMLElement): MenuLabels {
  return {
    openMenu: toggle.dataset.labelOpen ?? "",
    closeMenu: toggle.dataset.labelClose ?? "",
  };
}
