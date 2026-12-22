package com.banking.client;

import com.banking.client.ui.LoginFrame;
import com.banking.client.ui.UiTheme;
import com.banking.shared.BankingService;

import javax.swing.*;
import java.rmi.registry.LocateRegistry;
import java.rmi.registry.Registry;

public class BankingClient {
    public static void main(String[] args) throws Exception {
        String host = args.length > 0 ? args[0] : "localhost";
        int port = args.length > 1 ? Integer.parseInt(args[1]) : 1099;

        Registry registry = LocateRegistry.getRegistry(host, port);
        BankingService service = (BankingService) registry.lookup("BankingService");

        UiTheme.apply();
        SwingUtilities.invokeLater(() -> new LoginFrame(service).setVisible(true));
    }
}