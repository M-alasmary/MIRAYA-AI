import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.cwd(),skill='C:/Users/User/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/Presentations';
const {finalizePresentation}=await import(pathToFileURL(path.join(skill,'container_tools/artifact_tool_utils.mjs')).href);
const workspaceDir=path.join(root,'outputs/competition'),candidatePath=path.join(workspaceDir,'.build/MIRAYA_Telethon_draft.pptx'),finalPath=path.join(workspaceDir,'pptx/MIRAYA_Telethon_2026_verified.pptx');
const result=await finalizePresentation({workspaceDir,candidatePath,finalPath,pythonExecutable:'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/python/python.exe',integrityValidatorPath:path.join(skill,'container_tools/inspect_presentation_package_integrity.py'),layoutValidatorPath:path.join(skill,'container_tools/inspect_presentation_layout_geometry.py'),layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry','--validate-heading-fit'],explicitTotalSlideCount:20,requiredNativeTableOwnerSlides:[],requiredNativeChartOwnerSlides:[],fontPolicy:{basis:'design',families:['Arial']},verifyArtifactToolImport:true,receiptPath:path.join(workspaceDir,'.build/MIRAYA_Telethon_2026_verified.validation.json')});
console.log(JSON.stringify(result));
