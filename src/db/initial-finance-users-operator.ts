import {runApprovedOperator} from './approved-production-operator';
import {provisionInitialFinanceUsers} from './initial-finance-users';
runApprovedOperator({confirmationVariable:'CAMS_FINANCE_USERS_CONFIRM',confirmationValue:'APPROVED_INITIAL_FINANCE_USERS',inputVariable:'CAMS_FINANCE_USERS_INPUT_FILE'},provisionInitialFinanceUsers).then(result=>console.log(JSON.stringify(result))).catch(()=>{console.error('Initial finance user provisioning rejected. Verify approved release, administrator authentication, role catalog and private input.');process.exitCode=1;});
