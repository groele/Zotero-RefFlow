import {BasicTool, UITool, DialogHelper, makeHelperTool, unregister, DebugBridge} from "zotero-plugin-toolkit";
import { RefFlowProgress } from "./progressWindow";
import {config} from "../../package.json";

// Construct only the helpers used by RefFlow. Native Zotero 10 managers own
// item panes and preferences; no ItemBox/Keyboard/legacy tab patches are loaded.
class RefFlowToolkit extends BasicTool {
  UI=new UITool(this);
  ProgressWindow=RefFlowProgress;
  Dialog=makeHelperTool(DialogHelper,this);
  getDOMParser(): DOMParser {return new (this.getGlobal("window").DOMParser)();}
  unregisterAll(){RefFlowProgress.shutdown();unregister(this);if(__env__==="development")DebugBridge.unregister();}
}
export function createZToolkit() {
  const toolkit=new RefFlowToolkit();
  toolkit.basicOptions.log.prefix=`[${config.addonName}]`;
  toolkit.basicOptions.log.disableConsole=__env__==="production";
  toolkit.basicOptions.api.pluginID=config.addonID;
  if(__env__==="development")DebugBridge.register({disablePassword:false});
  return toolkit;
}
