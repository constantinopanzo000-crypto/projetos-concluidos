/****************************************************************************
**
** Copyright (C) 2016 The Qt Company Ltd.
** Contact: https://www.qt.io/licensing/
**
****************************************************************************/

(function() {
    "use strict";

    var QWebChannelMessageTypes = {
        Init: 0,
        Idle: 1,
        InitResponse: 2,
        SendPropertyUpdate: 3,
        InvokeMethod: 4,
        ConnectToSignal: 5,
        DisconnectFromSignal: 6,
        SetProperty: 7,
        Response: 8,
        Signal: 9
    };

    var QWebChannel = function(transport, initCallback) {
        if (typeof transport !== "object" || typeof transport.send !== "function") {
            console.error("The QWebChannel transport object is invalid!");
            return;
        }

        var channel = this;
        this.transport = transport;

        this.execCallbacks = {};
        this.execId = 0;
        this.exec = function(data, callback) {
            if (typeof callback === "function") {
                channel.execId++;
                channel.execCallbacks[channel.execId] = callback;
                data.id = channel.execId;
            }
            channel.transport.send(JSON.stringify(data));
        };

        this.objects = {};

        this.handleSignal = function(message) {
            var object = channel.objects[message.object];
            if (object) {
                object.signalEmitted(message.signal, message.args);
            } else {
                console.warn("Unhandled signal: " + message.object + "::" + message.signal);
            }
        };

        this.handleResponse = function(message) {
            if (!message.id) {
                console.error("Invalid response message received: ", JSON.stringify(message));
                return;
            }
            if (channel.execCallbacks[message.id]) {
                channel.execCallbacks[message.id](message.data);
                delete channel.execCallbacks[message.id];
            }
        };

        this.handlePropertyUpdate = function(message) {
            for (var i in message.signals) {
                var signal = message.signals[i];
                var object = channel.objects[signal[0]];
                if (object) {
                    object.signalEmitted(signal[1], signal[2]);
                }
            }
        };

        this.transport.onmessage = function(message) {
            var m = JSON.parse(message.data);
            switch (m.type) {
                case QWebChannelMessageTypes.Response:
                    channel.handleResponse(m);
                    break;
                case QWebChannelMessageTypes.Signal:
                    channel.handleSignal(m);
                    break;
                case QWebChannelMessageTypes.SendPropertyUpdate:
                    channel.handlePropertyUpdate(m);
                    break;
                default:
                    console.error("invalid message type received: ", m.type);
            }
        }

        this.exec({type: QWebChannelMessageTypes.Init}, function(data) {
            for (var objectName in data) {
                var objectInfo = data[objectName];
                var object = new QObject(objectName, objectInfo, channel);
                channel.objects[objectName] = object;
            }
            for (var objectName in channel.objects) {
                channel.objects[objectName].unwrapProperties();
            }
            if (initCallback) {
                initCallback(channel);
            }
        });
    };

    function QObject(name, data, channel) {
        this.__id__ = name;
        channel.objects[name] = this;

        this.__methods__ = [];
        this.__properties__ = {};
        this.__signals__ = {};

        var object = this;

        this.unwrapProperties = function() {
            for (var propName in object.__properties__) {
                var value = object.__properties__[propName];
                if (value && value["__id__"]) {
                    object.__properties__[propName] = channel.objects[value["__id__"]];
                }
            }
        };

        this.signalEmitted = function(signalName, args) {
            var signal = object.__signals__[signalName];
            if (signal) {
                signal.forEach(function(callback) {
                    callback.apply(callback, args);
                });
            }
        };

        this.setProperty = function(propName, value) {
            if (value instanceof QObject) {
                value = { "__id__": value.__id__ };
            }
            channel.exec({
                type: QWebChannelMessageTypes.SetProperty,
                object: object.__id__,
                property: propName,
                value: value
            });
        };

        data.methods.forEach(function(method) {
            object.__methods__.push(method[0]);
            object[method[0]] = function() {
                var args = [];
                var callback;
                for (var i = 0; i < arguments.length; ++i) {
                    if (typeof arguments[i] === "function") {
                        callback = arguments[i];
                        break;
                    }
                    args.push(arguments[i]);
                }
                channel.exec({
                    type: QWebChannelMessageTypes.InvokeMethod,
                    object: object.__id__,
                    method: method[0],
                    args: args
                }, callback);
            };
        });

        for (var propName in data.properties) {
            (function(propName, propInfo) {
                object.__properties__[propName] = propInfo[1];
                Object.defineProperty(object, propName, {
                    get: function() { return object.__properties__[propName]; },
                    set: function(value) {
                        object.setProperty(propName, value);
                    },
                    configurable: true,
                    enumerable: true
                });
            })(propName, data.properties[propName]);
        }

        for (var signalName in data.signals) {
            (function(signalName) {
                object.__signals__[signalName] = [];
                object[signalName] = {
                    connect: function(callback) {
                        if (typeof callback !== "function") {
                            console.error("Connect expects a function!");
                            return;
                        }
                        if (object.__signals__[signalName].indexOf(callback) === -1) {
                            object.__signals__[signalName].push(callback);
                        }
                    },
                    disconnect: function(callback) {
                        if (typeof callback !== "function") {
                            console.error("Disconnect expects a function!");
                            return;
                        }
                        var index = object.__signals__[signalName].indexOf(callback);
                        if (index !== -1) {
                            object.__signals__[signalName].splice(index, 1);
                        }
                    }
                };
            })(signalName);
        }
    }

    window.QWebChannel = QWebChannel;
})();