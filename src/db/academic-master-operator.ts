import {runApprovedOperator} from './approved-production-operator';
import {provisionAcademicMaster} from './academic-master-provision';
runApprovedOperator({confirmationVariable:'CAMS_ACADEMIC_MASTER_CONFIRM',confirmationValue:'APPROVED_HQ_ACADEMIC_MASTER',inputVariable:'CAMS_ACADEMIC_MASTER_INPUT_FILE'},provisionAcademicMaster).then(result=>console.log(JSON.stringify(result))).catch(()=>{console.error('Academic master provisioning rejected. Verify approved release, independent academic approvals and manifest.');process.exitCode=1;});
