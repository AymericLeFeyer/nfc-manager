// Catalogue des actions. Pour en ajouter une : un module dans ce dossier
// ({ type, label, icon, integration, fields, summary(params), run(params, {settings, ctx, tag}), test?(settings) })
// et une ligne ci-dessous.
import move from './move.js';
import homeAssistant from './home-assistant.js';
import mealie from './mealie.js';
import webhook from './webhook.js';

export const ACTIONS = [move, homeAssistant, mealie, webhook];
export const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.type, a]));

/** Intégrations testables depuis les réglages. */
export const INTEGRATIONS = {
  move: { label: 'Move', action: move },
  ha: { label: 'Home Assistant', action: homeAssistant },
  mealie: { label: 'Mealie (Bonap)', action: mealie },
};

/** Description sérialisable (pour l'interface et l'API). */
export const catalog = () => ACTIONS.map(({ type, label, icon, integration, fields }) => ({ type, label, icon, integration, fields }));
