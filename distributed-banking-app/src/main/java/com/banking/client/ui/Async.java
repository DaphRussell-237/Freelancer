package com.banking.client.ui;

import javax.swing.*;
import java.awt.*;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.function.Consumer;

public final class Async {
    private Async() {}

    public static <T> void call(Component owner,
                                Callable<T> work,
                                Consumer<T> onSuccess) {
        Window w = null;
        if (owner != null) {
            w = owner instanceof Window win ? win : SwingUtilities.getWindowAncestor(owner);
        }
        final Window busy = w;
        if (busy != null) busy.setCursor(Cursor.getPredefinedCursor(Cursor.WAIT_CURSOR));

        new SwingWorker<T, Void>() {
            @Override protected T doInBackground() throws Exception {
                return work.call();
            }
            @Override protected void done() {
                if (busy != null) busy.setCursor(Cursor.getDefaultCursor());
                try {
                    T r = get();
                    if (onSuccess != null) onSuccess.accept(r);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                    showError(owner, "Operation interrupted.");
                } catch (ExecutionException ex) {
                    Throwable cause = ex.getCause();
                    showError(owner, cause != null && cause.getMessage() != null
                            ? cause.getMessage() : "Operation failed.");
                } catch (Exception ex) {
                    showError(owner, ex.getMessage() == null ? "Operation failed." : ex.getMessage());
                }
            }
        }.execute();
    }

    private static void showError(Component owner, String message) {
        JOptionPane.showMessageDialog(owner, message, "Error", JOptionPane.ERROR_MESSAGE);
    }
}