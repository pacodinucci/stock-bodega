import { create } from "zustand";

type RouteLabelsState = {
  labels: Record<string, string>;
  setLabel: (key: string, label: string) => void;
  setLabels: (entries: Record<string, string>) => void;
  clear: () => void;
};

export const useRouteLabelsStore = create<RouteLabelsState>((set) => ({
  labels: {},
  setLabel: (key, label) =>
    set((s) => ({
      labels: { ...s.labels, [key]: label },
    })),
  setLabels: (entries) =>
    set((s) => ({
      labels: { ...s.labels, ...entries },
    })),
  clear: () => set({ labels: {} }),
}));
