// The actions The Turning Floor shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// The four reads return only what the public page shows (timetable, prices, levels,
// policies), so every site may use them. Booking a trial is not shared: it stays on this
// site's own page, where the visitor confirms it.
import { SiteActions } from "../site-actions.js";

class BridgeActions {
  /** Every site on the web: these reads return only public timetable and price facts. */
  static EVERY_SITE = ["*"];

  /** The page actions shared as they are, with the same names, input and rules. */
  static SHARED = ["get_studio_info", "search_classes", "check_class_fit", "quote_term"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    for (const definition of SiteActions.definitions()) {
      if (!BridgeActions.SHARED.includes(definition.name)) continue;
      actions.register({
        ...definition,
        availability: "bridge",
        callerOrigins: BridgeActions.EVERY_SITE,
      });
    }
  }
}

export const registerActions = BridgeActions.registerActions;
