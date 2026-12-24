// Stay inside Studio on start, pause and resume. Escape only pauses the exercise.
const rhythmPresentation=(()=>{
  let onExit=()=>{};
  return {collapse(){},leave(){onExit();},configure(handlers){onExit=handlers.onExit;}};
})();
