import {runApprovedOperator} from './approved-production-operator';
import {provisionAccountingMaster} from './accounting-master-provision';
runApprovedOperator({confirmationVariable:'CAMS_ACCOUNTING_MASTER_CONFIRM',confirmationValue:'APPROVED_HQ_ACCOUNTING_MASTER',inputVariable:'CAMS_ACCOUNTING_MASTER_INPUT_FILE'},provisionAccountingMaster).then(result=>console.log(JSON.stringify(result))).catch(()=>{console.error('Accounting master provisioning rejected. Verify approved release, operator identity, independent finance approvals and input.');process.exitCode=1;});
