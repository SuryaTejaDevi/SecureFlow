const { exec } = require("node:child_process");

eval(process.env.USER_SUPPLIED_CODE);
exec("echo " + process.env.USER_SUPPLIED_ARGUMENT);
