/** What the demo's battery plugin can do. Both the site and the app use this. */
export type Battery = { level: number; isCharging: boolean };
export type BatteryChange = Battery & { at: number };

export type BatteryPlugin = {
  methods: { get(): Battery };
  events: { change: BatteryChange };
};
