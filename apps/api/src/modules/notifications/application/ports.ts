export interface Notification {
  title: string;
  body: string;
  /** Deep-link data for the app, for example { screen: 'task', taskId }. */
  data?: Record<string, string>;
}

/** Sends a notification to every device of a user. Must never throw into business flows. */
export interface Notifier {
  notify(userId: string, notification: Notification): Promise<void>;
}
