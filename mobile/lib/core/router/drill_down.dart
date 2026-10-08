import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

// How a screen opens another one.
//
// The drawer switches between top-level screens with go(), which replaces the
// stack — the same thing a sidebar click does on the web. But a screen that
// drills INTO another one (the inbox opening one channel, Leads Box opening one
// channel's leads, the dashboard opening a conversation) has to leave itself
// behind, or the phone's back button closes the app instead of stepping back.
extension DrillDown on BuildContext {
  /// Opens [path] with this screen kept behind it, so back returns here.
  void drillTo(String path) => push(path);

  /// Swaps this screen for [path] without growing the stack — for moving
  /// sideways between peers, such as one channel tab to another, so back still
  /// leads to whatever opened the first one.
  void swapTo(String path) => pushReplacement(path);

  /// Steps back, falling back to [path] when there is nothing behind — a deep
  /// link, a push notification, or a screen reached from the drawer.
  void backTo(String path) => canPop() ? pop() : go(path);
}
