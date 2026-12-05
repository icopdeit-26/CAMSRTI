import {runApprovedOperator} from './approved-production-operator';
import {provisionInitialAcademicUsers} from './initial-academic-users';
runApprovedOperator({confirmationVariable:'CAMS_ACADEMIC_USERS_CONFIRM',confirmationValue:'APPROVED_INITIAL_ACADEMIC_USERS',inputVariable:'CAMS_ACADEMIC_USERS_INPUT_FILE'},provisionInitialAcademicUsers).then(result=>console.log(JSON.stringify(result))).catch(()=>{console.error('Initial academic user provisioning rejected. Verify approved release, administrator authentication, role catalog and private input.');process.exitCode=1;});
