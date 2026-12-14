package app.qqreader.reader.checks;

import android.app.job.JobParameters;
import android.app.job.JobService;

/**
 * Android starts this now and then (owner's interval, Wi-Fi only if chosen,
 * never on low battery) to run one background check. The work runs on its own
 * thread; Android may stop it early, and then it simply ends.
 */
public class CheckJobService extends JobService {
    private volatile boolean stopped;

    @Override
    public boolean onStartJob(JobParameters params) {
        stopped = false;
        new Thread(() -> {
            try {
                CheckRunner.run(getApplicationContext(), () -> stopped);
            } finally {
                jobFinished(params, false);
            }
        }, "qq-check").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        stopped = true;
        return false; // the next scheduled check comes anyway
    }
}
